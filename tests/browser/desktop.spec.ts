import assert from "node:assert/strict";
import { expect, type Page, test } from "@playwright/test";
import { lightNow, revealing, setTheme } from "./light";

for (const [width, height] of [
	[1440, 900],
	[1025, 480],
] as const) {
	test(`windows can be dragged to the desktop edges at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/blog/");
		await expect(page.locator("html")).toHaveClass("desktop-ready");
		const win = page.locator(".window-writing");
		// The Blog window hides its title, so it is dragged by an empty point on its header.
		const handle = win.locator("[data-drag]");
		await expect(handle.getByRole("heading")).toBeHidden();
		const bar = await page.locator(".world-bar").boundingBox();
		const header = await handle.boundingBox();
		assert.ok(bar && header, "Menu bar or window header is missing");
		const dragTo = async (x: number, y: number) => {
			await handle.hover({ position: { x: header.width * 0.75, y: header.height / 2 } });
			await page.mouse.down();
			await page.mouse.move(x, y);
			await page.mouse.up();
			const bounds = await win.boundingBox();
			assert.ok(bounds, "Blog window is missing");
			return bounds;
		};
		const topLeft = await dragTo(0, 0);
		expect(topLeft.x).toBe(0);
		expect(topLeft.y).toBe(bar.y + bar.height);
		const bottomRight = await dragTo(width - 1, height - 1);
		const desktop = await page.locator("#desktop").boundingBox();
		assert.ok(desktop);
		expect(bottomRight.x + bottomRight.width).toBe(width);
		expect(bottomRight.y + bottomRight.height).toBe(desktop.y + desktop.height);
	});
}

test("each frame edge and corner resizes only the sides being dragged", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/experiments/");
	const win = page.locator(".window-experiments.active");
	// Drag left 8px and down 8px from each handle.
	for (const [edge, left, top, width, height] of [
		["n", 0, 8, 0, -8],
		["ne", 0, 8, -8, -8],
		["e", 0, 0, -8, 0],
		["se", 0, 0, -8, 8],
		["s", 0, 0, 0, 8],
		["sw", -8, 0, 8, 8],
		["w", -8, 0, 8, 0],
		["nw", -8, 8, 8, -8],
	] as const) {
		const box = await win.boundingBox();
		const handle = await win.locator(`[data-resize="${edge}"]`).boundingBox();
		assert.ok(box && handle);
		const x = handle.x + handle.width / 2;
		const y = handle.y + handle.height / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x - 8, y + 8);
		await page.mouse.up();
		expect(await win.boundingBox(), edge).toEqual({
			x: box.x + left,
			y: box.y + top,
			width: box.width + width,
			height: box.height + height,
		});
	}
});

test("About and the header paint the correct state on first visit and reload", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.addInitScript(() => {
		document.addEventListener(
			"windowmotion",
			() => document.documentElement.setAttribute("data-observed-motion", ""),
			true,
		);
	});

	// Hold the deferred client so the server-rendered window can be checked before startup.
	const about = page.locator(".window-about");
	const aboutTask = page.locator('[data-app="about"]');
	const start = await pauseClient(page);
	await page.goto("/", { waitUntil: "commit" });
	await expect(about).toBeVisible();
	const bounds = () =>
		about.evaluate((node: HTMLElement) => [
			node.offsetLeft,
			node.offsetTop,
			node.offsetWidth,
			node.offsetHeight,
		]);
	await checkPendingBars(page);
	const initialBounds = await bounds();
	start();
	const html = page.locator("html");
	await expect(html).toHaveClass("desktop-ready");
	await checkReadyBars(page, true);
	expect(await bounds()).toEqual(initialBounds);
	await expect(html).not.toHaveAttribute("data-observed-motion");
	await page.unroute("**/*.js");

	await about.locator("[data-close]").click();
	await expect(aboutTask).toHaveAccessibleName(`Open ${await aboutTask.getAttribute("data-name")}`);
	await expect(aboutTask).toHaveAttribute("aria-current", "false");
	await expect(aboutTask).toBeFocused();
	await page.locator(".header-status [data-theme-switch]").focus();
	await page.keyboard.press("F6");
	await expect(aboutTask).toBeFocused();
	const resume = await pauseClient(page);
	await page.reload({ waitUntil: "commit" });
	await expect(about).toBeAttached();
	await expect(about).toBeHidden();
	await checkPendingBars(page);
	resume();
	await expect(html).toHaveClass("desktop-ready");
	await expect(about).toHaveCount(0);
	await checkReadyBars(page, false);
	await expect(aboutTask).toHaveAttribute("aria-current", "false");
	await expect(html).not.toHaveAttribute("data-observed-motion");
	await aboutTask.click();
	await expect(about).toBeVisible();
	await expect(html).toHaveAttribute("data-observed-motion", "");
});

test("production apps retain routes and dock actions", async ({ page }) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	await expect(page.locator(".window-about")).toBeVisible();
	await page.locator('[data-app="blog"]').click();
	await expect(page).toHaveURL(/\/blog\/$/);
	await expect(page.getByRole("region").and(page.locator(".window-writing"))).toBeVisible();
	await page.reload();
	await expect(page.locator("[data-window]")).toHaveCount(2);
	await page.locator('[data-app="about"]').click();
	await expect(page.locator(".window-about [data-drag]")).toBeFocused();
	await expect(page).toHaveURL(/\/about\/$/);
	expect(errors).toEqual([]);
});

test("the theme switch reveals the new light, and a press mid-reveal turns it back", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	const toggle = page.locator(".header-status").getByRole("switch", { name: "Dark theme" });
	await toggle.click();
	await expect(toggle).toBeChecked();
	await expect.poll(() => revealing(page)).toBe(true);
	// The reveal covers the page, so the press lands on the root over the dial, as a visitor's does.
	const dial = await page.locator(".header-status .theme-dial").boundingBox();
	assert.ok(dial);
	await page.mouse.click(dial.x + dial.width / 2, dial.y + dial.height / 2);
	await expect(toggle).not.toBeChecked();
	await expect.poll(() => lightNow(page)).toEqual({ end: "day", running: 0 });
	await page.reload();
	await expect(toggle).not.toBeChecked();
	await expect(page.locator(".world")).toHaveAttribute("data-light-end", "day");
});

test("the theme switch turns the light at once under reduced motion and keeps it on reload", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	await expect(page.locator(".view-menu")).toHaveCount(0);
	const toggle = page.locator(".header-status").getByRole("switch", { name: "Dark theme" });
	await toggle.click();
	expect(await lightNow(page)).toEqual({ end: "night", running: 0 });
	await toggle.press("Space");
	expect(await lightNow(page)).toEqual({ end: "day", running: 0 });
	await toggle.press("Space");
	expect(await lightNow(page)).toEqual({ end: "night", running: 0 });
	await page.reload();
	await expect(toggle).toBeChecked();
	await setTheme(page, "day");
	await expect(toggle).not.toBeChecked();
});

test("static routes are readable without JavaScript", async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	for (const path of ["/", "/about/", "/blog/"]) {
		await page.goto(`http://127.0.0.1:14323${path}`);
		await expect(page.locator("[data-window]")).toBeVisible();
		await expect(page.locator(".static-navigation").first()).toBeVisible();
		expect(
			await page.locator("[data-window]").evaluate((el) => el.scrollHeight <= el.clientHeight + 2),
		).toBe(true);
	}
	await context.close();
});

test("desktop scene renders with no missing local assets", async ({ page }) => {
	const failures: string[] = [];
	page.on("response", (response) => {
		if (response.url().startsWith("http://127.0.0.1") && response.status() >= 400) {
			failures.push(response.url());
		}
	});
	await page.goto("/");
	await page.locator('[data-app="blog"]').click();
	await expect(page.locator(".window-writing .writing-content")).toBeVisible();
	await page.waitForFunction(() =>
		[...document.querySelectorAll(".window")]
			.flatMap((el) => el.getAnimations())
			.every((animation) => animation.playState === "finished"),
	);
	expect(failures).toEqual([]);
});

test("the theme switch and Bogotá clock fit at every header breakpoint", async ({ page }) => {
	await page.goto("/");
	const bar = page.locator(".world-bar");
	const toggle = bar.getByRole("switch", { name: "Dark theme" });
	const clock = bar.locator("time");
	await expect(clock).toHaveText(/^BOG \d\d:\d\d$/);
	const controls = [bar.getByRole("link"), ...(await bar.getByRole("button").all()), toggle, clock];
	for (const width of [1025, 1100, 1101, 1440]) {
		await page.setViewportSize({ width, height: 800 });
		for (const control of controls) {
			await expect(control).toBeInViewport({ ratio: 1 });
		}
		await expect(toggle).toBeEnabled();
	}
});

for (const [width, height] of [
	[1025, 580],
	[1440, 900],
	[3840, 2160],
] as const) {
	test(`Dock opens, focuses and closes apps at ${width} × ${height}`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/");
		const dock = page.getByRole("navigation", { name: "Dock" });
		await expect(dock).toBeVisible();
		for (const button of await dock.getByRole("button").all()) {
			await expect(button.locator(".dock-label")).toBeVisible();
		}
		await expect(page.locator('[data-app="about"]')).toHaveAttribute("aria-current", "true");
		const blog = page.locator('[data-app="blog"]');
		await blog.click();
		const writing = page.locator(".window-writing");
		await expect(writing).toBeVisible();
		await expect(blog).toHaveAccessibleName(`Focus ${await blog.getAttribute("data-name")}`);
		await expect(blog).toHaveAttribute("aria-current", "true");
		await writing.locator("[data-maximize]").click();
		await expect(writing).toHaveClass(/maximized/);
		await expect(dock).toBeVisible();
		await writing.locator("[data-close]").click();
		await expect(writing).toBeHidden();
	});
}

test("long titles leave a narrow desktop window's controls reachable", async ({ page }) => {
	await page.setViewportSize({ width: 1100, height: 700 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	const win = page.locator(".window-about");
	await page.setViewportSize({ width: 1025, height: 700 });
	await win.getByRole("heading", { name: "About me" }).evaluate((heading) => {
		heading.textContent =
			"What I learned from building a headless desktop with Astro and TypeScript";
	});
	await win.evaluate((node) => {
		node.style.width = "var(--window-min-width)";
	});
	const close = win.locator("[data-close]");
	await expect(close).toBeInViewport({ ratio: 1 });
	await close.click();
	await expect(win).toHaveCount(0);
});

test("closing a window makes it inert during its retreat animation", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/blog/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");

	const win = page.locator(".window-writing");
	const retreat = await win.evaluate((node) => {
		node.querySelector<HTMLElement>("[data-close]")?.click();
		const effect = node.getAnimations()[0]?.effect as KeyframeEffect;
		return { inert: node.hasAttribute("inert"), duration: effect.getTiming().duration };
	});
	expect(retreat.inert).toBe(true);
	expect(Number(retreat.duration)).toBeGreaterThan(0);
	await expect(win).toHaveCount(0);
});

async function checkPendingBars(page: Page) {
	for (const bar of [page.locator(".world-bar"), page.locator(".desktop-dock")]) {
		await expect(bar).toBeAttached();
		await expect(bar).toBeHidden();
	}
}

async function checkReadyBars(page: Page, aboutOpen: boolean) {
	const topbar = page.locator(".world-bar");
	await expect(topbar).toBeVisible();
	await expect(page.locator(".desktop-dock")).toBeVisible();
	const about = page.locator('.dock-app[data-app="about"]');
	const title = await about.getAttribute("data-name");
	assert.ok(title);
	await expect(about).toHaveAttribute("aria-current", String(aboutOpen));
	await expect(topbar.locator("#clock")).toHaveText(/^BOG \d\d:\d\d$/);
	await expect(about).toHaveAccessibleName(`${aboutOpen ? "Focus" : "Open"} ${title}`);
}

async function pauseClient(page: Page) {
	const gate = Promise.withResolvers<void>();
	await page.route("**/*.js", async (route) => {
		await gate.promise;
		await route.continue();
	});
	return gate.resolve;
}
