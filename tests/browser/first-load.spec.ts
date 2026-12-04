import { expect, type Page, type Route, test } from "@playwright/test";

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

test("fonts load from the site with no third-party requests", async ({ page }) => {
	const thirdParty: string[] = [];
	page.on("request", (request) => {
		if (!request.url().startsWith("http://127.0.0.1")) {
			thirdParty.push(request.url());
		}
	});
	await page.goto("/");
	await page.evaluate(() => document.fonts.ready);
	const families = await page.evaluate(() =>
		[...document.fonts].filter((face) => face.status === "loaded").map((face) => face.family),
	);
	for (const name of ["Open Sans", "Sora", "Caveat", "DM Mono"]) {
		expect(families.some((family) => family.startsWith(name))).toBe(true);
	}
	expect(thirdParty).toEqual([]);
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
		await release();
		await expect(page.locator("html")).toHaveClass(/mobile-ready/);
		await expectSameLayout(page, items, first);
	});
}

// 1100px is a desktop whose article window is narrow enough for the compact reading layout.
for (const width of [390, 768, 1100]) {
	test(`the article keeps its first-paint layout when the reader mounts at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 844 });
		const release = await holdScripts(page);
		await page.goto("/blog/the-craft-still-lives/", { waitUntil: "commit" });
		const article = page.locator(".window-article");
		await expect(article.getByRole("heading", { level: 1 })).toBeVisible();
		await page.evaluate(() => document.fonts.ready);
		const items = [
			".article-hero img",
			".article-opening h1",
			"[data-byline]",
			".article-body > p",
			".article-body h2",
		];
		const first = await layout(page, items);
		await release();
		await expect(article).toHaveAttribute("data-client-state", "ready");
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

test("desktops preload a shell that resolves, and phones never download it", async ({
	browser,
	page,
}) => {
	const preloads = page.locator('link[rel="modulepreload"][data-desktop-shell]');
	await page.goto("/");
	await expect(preloads.first()).toBeAttached();
	const shell = await preloads.evaluateAll((links) =>
		links.map((link) => String(link.getAttribute("href"))),
	);
	for (const href of shell) {
		expect((await page.request.get(href)).ok()).toBe(true);
	}

	// The first file is the desktop shell itself; the rest are chunks it shares with other code.
	const desktopShell = String(shell[0]);
	// Resizing this page would race the reload the site makes on crossing to the phone layout.
	const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
	const requested: string[] = [];
	phone.on("request", (request) => requested.push(new URL(request.url()).pathname));
	await phone.goto(new URL("/", page.url()).href);
	await expect(phone.locator("html")).toHaveClass(/mobile-ready/);
	await expect(phone.locator('link[rel="modulepreload"][data-desktop-shell]')).toHaveCount(0);
	expect(requested).not.toContain(desktopShell);
	await phone.close();
});
