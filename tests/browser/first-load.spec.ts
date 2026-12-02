import { expect, type Page, type Route, test } from "@playwright/test";
import { lightKey } from "../../src/site/preferences";

/** Holds every script until `release`, so a test can see the page as it first paints. */
async function holdScripts(page: Page) {
	const held: Route[] = [];
	let released = false;
	await page.route(/\/_astro\/.*\.js$/, (route) =>
		released ? route.continue() : held.push(route),
	);
	return async () => {
		released = true;
		await Promise.all(held.map((route) => route.continue()));
	};
}

/** Where the bar's controls and the letter's lines sit. */
const layout = (page: Page, selectors: string[]) =>
	page.evaluate(
		(list) =>
			list.map((selector) => {
				const node = document.querySelector(selector);
				if (!node) {
					throw new Error(`Missing ${selector}`);
				}
				const box = node.getBoundingClientRect();
				const visible = getComputedStyle(node).display !== "none" && box.width > 0;
				return { selector, visible, edges: [box.x, box.y, box.width, box.height] };
			}),
		selectors,
	);

/**
 * Nothing appears, disappears or moves. The desktop writes window geometry in whole pixels when it
 * mounts, so a box may settle by part of a pixel.
 */
async function expectSameLayout(
	page: Page,
	selectors: string[],
	first: Awaited<ReturnType<typeof layout>>,
) {
	const next = await layout(page, selectors);
	expect(next.map((box) => [box.selector, box.visible])).toEqual(
		first.map((box) => [box.selector, box.visible]),
	);
	const moved = next.flatMap((box, index) =>
		box.edges.flatMap((value, edge) => {
			const before = first[index]?.edges[edge] ?? Number.NaN;
			return Math.abs(value - before) < 1
				? []
				: [`${box.selector} edge ${edge}: ${before} → ${value}`];
		}),
	);
	expect(moved).toEqual([]);
}

test("fonts are served from the site and the first screen's faces are preloaded", async ({
	page,
}) => {
	const thirdParty: string[] = [];
	page.on("request", (request) => {
		if (!request.url().startsWith("http://127.0.0.1")) {
			thirdParty.push(request.url());
		}
	});
	await page.goto("/");
	await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(4);
	await page.evaluate(() => document.fonts.ready);
	const families = await page.evaluate(() =>
		[...document.fonts].filter((face) => face.status === "loaded").map((face) => face.family),
	);
	for (const name of ["Open Sans", "Sora", "Caveat", "DM Mono"]) {
		expect(families.some((family) => family.startsWith(name))).toBe(true);
	}
	// Each family falls back to a metric-matched local font while it loads.
	await expect(page.locator(".about-copy h1")).toHaveCSS("font-family", /Sora.*fallback: Arial/);
	expect(thirdParty).toEqual([]);
});

test("the letter's photos load with the page and never show their alt text", async ({ page }) => {
	await page.goto("/");
	const photos = page.locator(".about-letter .about-snap img");
	await expect(photos).toHaveCount(3);
	for (const photo of await photos.all()) {
		await expect(photo).toHaveAttribute("loading", "eager");
		await expect(photo).toHaveCSS("color", "rgba(0, 0, 0, 0)");
	}
	await expect(photos.first()).toHaveAttribute("fetchpriority", "high");
	// The enlarged copies wait in closed dialogs until they open.
	await expect(page.locator("dialog img[loading='eager']")).toHaveCount(0);
});

for (const width of [390, 768]) {
	test(`the phone bar and letter keep their first-paint layout when the shell mounts at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 844 });
		const release = await holdScripts(page);
		await page.goto("/", { waitUntil: "commit" });
		const nav = page.getByRole("navigation", { name: "Primary navigation" });
		await expect(nav).toBeVisible();
		await page.evaluate(() => document.fonts.ready);
		const items = [
			".wordmark",
			'.mobile-nav a[href="/about/"]',
			'.mobile-nav a[href="/blog/"]',
			'.mobile-nav a[href="/experiments/"]',
			".mobile-menu-trigger",
			".mobile-theme",
			".about-copy h1",
			".about-body p",
			".about-signature-name",
			".about-portrait figcaption",
		];
		const first = await layout(page, items);
		// Before the light controller mounts, the signature already prints in the day ink it will
		// take once lit, not the letter's plain ink.
		const [ink, dayInk] = await page.locator(".about-signature-name").evaluate((el) => {
			const probe = document.createElement("span");
			probe.style.color = "var(--day-ink)";
			el.append(probe);
			const day = getComputedStyle(probe).color;
			probe.remove();
			return [getComputedStyle(el).color, day];
		});
		expect(ink).toBe(dayInk);
		await release();
		await expect(page.locator("html")).toHaveClass(/mobile-ready/);
		await expectSameLayout(page, items, first);
	});
}

test("the desktop window keeps its first-paint layout and the bar fades in once live", async ({
	page,
}) => {
	const release = await holdScripts(page);
	await page.goto("/", { waitUntil: "commit" });
	await expect(page.locator(".window-about")).toBeVisible();
	await expect(page.locator(".world-bar")).toBeHidden();
	await page.evaluate(() => document.fonts.ready);
	const items = [".window-about", ".about-copy h1", ".about-body p", ".about-signature-name"];
	const first = await layout(page, items);
	await release();
	await expect(page.locator("html")).toHaveClass(/desktop-ready/);
	await expect(page.locator(".world-bar")).toBeVisible();
	await expectSameLayout(page, items, first);
});

test("desktops fetch the shell with the page's styles, first for a returning visitor, and phones never do", async ({
	page,
}) => {
	const preloads = page.locator('link[rel="modulepreload"][data-desktop-shell]');
	await page.goto("/");
	await expect(preloads.first()).toBeAttached();
	const shell = await preloads.evaluateAll((links) =>
		links.map((link) => [link.getAttribute("href"), (link as HTMLLinkElement).fetchPriority]),
	);
	// A fresh visit paints from the styles alone, so the shell waits for them.
	expect(shell.every(([, priority]) => priority === "low")).toBe(true);
	for (const [href] of shell) {
		expect((await page.request.get(String(href))).ok()).toBe(true);
	}
	// A returning visitor's desktop stays hidden until the shell runs, so it goes first.
	await page.evaluate((key) => localStorage.setItem(key, "100"), lightKey);
	await page.reload();
	await expect(page.locator("html")).toHaveClass(/desktop-ready/);
	expect(
		await preloads.evaluateAll((links) =>
			links.map((link) => (link as HTMLLinkElement).fetchPriority),
		),
	).toContain("high");

	// The first file is the desktop shell itself; the rest are chunks it shares with other code.
	const desktopShell = String(shell[0]?.[0]);
	const requested: string[] = [];
	page.on("request", (request) => requested.push(new URL(request.url()).pathname));
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass(/mobile-ready/);
	await expect(preloads).toHaveCount(0);
	expect(requested).not.toContain(desktopShell);
});
