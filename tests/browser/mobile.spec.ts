import assert from "node:assert/strict";
import { expect, test } from "@playwright/test";
import { lightNow } from "./light";

for (const width of [320, 390, 768, 1024]) {
	test(`mobile pages use native navigation and edge-to-edge glass at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 844 });
		await page.goto("/");
		const nav = page.getByRole("navigation", { name: "Primary navigation" });
		// Phones keep About me and Blog in the bar; the menu holds the rest.
		const phone = width <= 480;
		await expect(page.getByRole("button", { name: "Menu" })).toBeVisible({ visible: phone });
		await expect(nav.getByRole("link")).toHaveText(
			phone ? ["About me", "Blog"] : ["About me", "Blog", "Experiments"],
		);
		await expect(nav.getByRole("link", { name: "About me" })).toHaveAttribute(
			"aria-current",
			"page",
		);
		await expect.poll(() => nav.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
		await expect(page.locator(".desktop-dock")).toBeHidden();
		await expect(page.locator("#clock")).toBeHidden();
		await expect(page.locator(".header-status [data-theme-switch]")).toBeHidden();
		await expect(page.locator(".window [data-drag]")).toBeHidden();
		await expect(page.locator(".window [data-resize]:visible")).toHaveCount(0);
		const bar = await nav.locator("..").boundingBox();
		const content = page.locator(".window-content");
		assert.ok(bar);
		const pane = await content.boundingBox();
		assert.ok(pane);
		expect({ x: pane.x, y: pane.y, width: pane.width }).toEqual({ x: 0, y: bar.height, width });
		// The pane fills the viewport under the bar; a longer page runs past it and the page scrolls.
		expect(pane.height).toBeGreaterThanOrEqual(844 - bar.height);
		await expect(content).toHaveCSS("backdrop-filter", /blur/);
		await page.screenshot({ path: `test-results/site-mobile-${width}.png` });
		await nav.getByRole("link", { name: "Blog" }).click();
		await expect(page).toHaveURL("/blog/");
		await expect(nav.getByRole("link", { name: "Blog" })).toHaveAttribute("aria-current", "page");
		await expect(page.locator("[data-window]")).toHaveCount(1);
		await page.goBack();
		await expect(page).toHaveURL("/");
		await expect(page.getByRole("heading", { level: 1 })).toContainText("Ospina");
	});
}

test("Wallpaper Studio is available on mobile with a preview and group switcher", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/experiments/");
	// The studio is no longer flagged desktop-only in the experiments listing.
	await expect(page.getByRole("link", { name: /Wallpaper Studio/ })).not.toContainText(
		"Desktop only",
	);

	await page.goto("/wallpaper-studio/");
	const studio = page.locator(".window-wallpaper");
	await expect(studio).toHaveAttribute("data-client-state", "ready");
	await expect(studio).toBeVisible();
	await expect(page.locator(".mobile-unavailable")).toHaveCount(0);
	// The full-screen mobile layout mobile.ts builds: a live preview and a segmented switcher.
	await expect(studio.locator(".atlas-preview")).toBeVisible();
	const tabs = studio.getByRole("tablist", { name: "Control groups" });
	await expect(tabs.getByRole("tab")).toHaveText(["Strands", "Flow", "Waves", "Origins", "Inks"]);
	// Switching a segment reveals its group and hides the rest.
	await tabs.getByRole("tab", { name: "Inks" }).click();
	await expect(studio.locator(".ink-table")).toBeVisible();
	await expect(studio.locator('.atlas-group[aria-label="Strands"]')).toBeHidden();
	// The studio fits the viewport with no scroll (the pads would otherwise swallow it).
	const overflow = await page.evaluate(
		() => document.documentElement.scrollHeight - document.documentElement.clientHeight,
	);
	expect(overflow).toBeLessThanOrEqual(2);
});

test("crossing to mobile preserves desktop windows and follows their history as pages", async ({
	page,
}) => {
	await page.goto("/");
	await page.getByRole("button", { name: "Open Blog" }).click();
	await expect(page.locator(".window-writing")).toBeVisible();
	const snapshot = () => page.evaluate(() => localStorage.getItem("joq-desktop-windows-v1"));
	const desktop = await snapshot();
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(page.locator("html")).toHaveClass("mobile-ready");
	expect(await snapshot()).toBe(desktop);
	await page.goBack();
	await expect(page).toHaveURL("/");
	await expect(page.locator(".window-about")).toBeVisible();
	await page.goForward();
	await expect(page.locator(".window-writing")).toBeVisible();
	expect(await snapshot()).toBe(desktop);
});

test("the phone menu's Theme switch animates and persists across pages", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/");
	const menu = page.getByRole("button", { name: "Menu" });
	const toggle = page.getByRole("switch", { name: "Dark theme" });
	const world = page.locator(".world");
	await menu.click();
	await toggle.check();
	await expect(world).not.toHaveCSS("--light-progress", "0");
	await expect(world).toHaveCSS("--light-progress", "1");
	await page.keyboard.press("Escape");
	await page.getByRole("link", { name: "joq.dev/blog" }).click();
	await menu.click();
	await expect(toggle).toBeChecked();
	// The page change's fade began with motion allowed and outlives the switch to reduced motion.
	await page.waitForFunction(() =>
		document.getAnimations().every((a) => a.playState !== "running"),
	);
	await page.emulateMedia({ reducedMotion: "reduce" });
	await toggle.uncheck();
	expect(await lightNow(page)).toEqual({ end: "day", progress: "0", running: 0 });
	await page.reload();
	await menu.click();
	await expect(toggle).not.toBeChecked();
});

test("the bar's Dark mode button and the phone menu's switch share one state", async ({ page }) => {
	await page.setViewportSize({ width: 768, height: 844 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	const button = page.getByRole("button", { name: "Dark mode" });
	await button.click();
	expect(await lightNow(page)).toEqual({ end: "night", progress: "1", running: 0 });
	await expect(button).toHaveAttribute("aria-pressed", "true");
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(button).toBeHidden();
	await page.getByRole("button", { name: "Menu" }).click();
	await expect(page.getByRole("switch", { name: "Dark theme" })).toBeChecked();
	await page.getByRole("switch", { name: "Dark theme" }).uncheck();
	await page.setViewportSize({ width: 768, height: 844 });
	await expect(button).toHaveAttribute("aria-pressed", "false");
});

test("the phone menu drops a sheet from the bar without changing the bar's glass", async ({
	page,
}) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto("/");
	const bar = page.locator(".world-bar");
	const menu = page.getByRole("button", { name: "Menu" });
	const sheet = page.locator(".mobile-menu-sheet");
	const more = page.getByRole("navigation", { name: "More pages" });
	await expect(menu).toHaveAttribute("aria-expanded", "false");
	await expect(more).toBeHidden();
	const glass = await bar.evaluate((el) => getComputedStyle(el).backdropFilter);
	await menu.click();
	await expect(menu).toHaveAttribute("aria-expanded", "true");
	await expect(more.getByRole("link", { name: /Experiments/ })).toBeVisible();
	await expect(page.getByRole("switch", { name: "Dark theme" })).toBeVisible();
	// The sheet's top band is the bar's own glass, so the bar hands it over unchanged.
	await expect(sheet).toHaveCSS("backdrop-filter", glass);
	await expect(bar).toHaveCSS("backdrop-filter", "none");
	await page.keyboard.press("Escape");
	await expect(menu).toBeFocused();
	await expect(menu).toHaveAttribute("aria-expanded", "false");
	await expect(more).toBeHidden();
	await expect(bar).toHaveCSS("backdrop-filter", glass);
	await menu.click();
	await page.mouse.click(40, 700);
	await expect(menu).toHaveAttribute("aria-expanded", "false");
	await menu.click();
	await more.getByRole("link", { name: /Experiments/ }).click();
	await expect(page).toHaveURL("/experiments/");
	await expect(menu).toHaveAttribute("aria-expanded", "false");
	await expect(page.locator('#mobile-menu a[href="/experiments/"]')).toHaveAttribute(
		"aria-current",
		"page",
	);
});

test("Paper previews follow the site theme in reading settings and on the Aa button", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/blog/the-craft-still-lives/");
	const sample = page.locator(".window-article");
	const settings = sample.getByRole("button", { name: "Reading settings" });
	const sheet = sample.locator(".page-sheet");
	const dot = settings.locator(".corner-dot");
	for (const scheme of ["light", "dark"]) {
		if (scheme === "dark") {
			await page.getByRole("button", { name: "Menu" }).click();
			await page.getByRole("switch", { name: "Dark theme" }).check();
			await page.keyboard.press("Escape");
		}
		await settings.click();
		await expect(sheet).toHaveCSS("color-scheme", scheme);
		const paper = await sheet.evaluate((el) => getComputedStyle(el).backgroundColor);
		await expect(sheet.locator('[data-swatch="paper"]')).toHaveCSS("background-color", paper);
		await expect(dot).toHaveCSS("background-color", paper);
		await page.keyboard.press("Escape");
	}
});

for (const reducedMotion of ["reduce", "no-preference"] as const) {
	test(`mobile navigation keeps the same navbar and honors motion preference ${reducedMotion}`, async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1024, height: 844 });
		await page.emulateMedia({ reducedMotion });
		await page.goto("/about/");
		await expect(page.locator("html")).toHaveClass("mobile-ready");
		const header = await page.locator(".world-bar").elementHandle();
		assert.ok(header);
		// Observe the first incoming frame before the short fade can finish.
		const motion = await page.evaluate(
			() =>
				new Promise<boolean>((resolve) => {
					const area = document.querySelector("#desktop");
					if (!area) {
						throw new Error("Missing page content");
					}
					const observer = new MutationObserver(() => {
						observer.disconnect();
						resolve(
							area.getAnimations({ subtree: true }).some((animation) => {
								const effect = animation.effect as KeyframeEffect;
								return effect.getKeyframes()[0]?.filter === "blur(4px)";
							}),
						);
					});
					observer.observe(area, { childList: true });
					document.querySelector<HTMLAnchorElement>('.mobile-nav a[href="/blog/"]')?.click();
				}),
		);
		expect(motion).toBe(reducedMotion === "no-preference");
		expect(await header.evaluate((node) => node === document.querySelector(".world-bar"))).toBe(
			true,
		);
		await expect(page).toHaveTitle("Blog — joq.dev");
		await page.goBack();
		await expect(page.locator(".window-about")).toBeVisible();
		expect(await header.evaluate((node) => node.isConnected)).toBe(true);
	});
}

test("changing destinations during a pending mobile request keeps the last selection", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("mobile-ready");
	const release = Promise.withResolvers<void>();
	const started = Promise.withResolvers<void>();
	await page.route("**/blog/", async (route) => {
		started.resolve();
		await release.promise;
		await route.fulfill({ status: 503, body: "Unavailable" });
	});
	const nav = page.getByRole("navigation", { name: "Primary navigation" });
	await nav.getByRole("link", { name: "Blog" }).click();
	await started.promise;
	await expect(page.locator(".window-about")).toBeVisible();
	await nav.getByRole("link", { name: "About me" }).click();
	release.resolve();
	await expect(page).toHaveURL("/about/");
	await expect(page.locator(".window-about")).toBeVisible();
	await expect(nav.getByRole("link", { name: "About me" })).toHaveAttribute("aria-current", "page");
});

test("Back restores the previous mobile page's scroll", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 744 });
	await page.goto("/about/");
	await expect(page.locator("html")).toHaveClass("mobile-ready");
	await page.addStyleTag({ content: ".about-copy {min-height: 2300px;}" });
	await page.evaluate(() => window.scrollTo(0, 640));
	// Tap the sticky navbar at its visible position without scrolling the target into view.
	const blog = await page
		.getByRole("navigation", { name: "Primary navigation" })
		.getByRole("link", { name: "Blog" })
		.boundingBox();
	assert.ok(blog);
	await page.mouse.click(blog.x + blog.width / 2, blog.y + blog.height / 2);
	await expect(page.locator(".window-writing")).toBeVisible();
	expect(await page.evaluate(() => window.scrollY)).toBe(0);
	await page.goBack();
	await expect(page.locator(".window-about")).toBeVisible();
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(640);
});
