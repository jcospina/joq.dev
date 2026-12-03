import { createHash } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";

import { legacyLightKey, lightKey } from "../../src/site/preferences";
import { setTheme } from "./light";
import { selectAnotherPalette } from "./palette";

async function wallpaperHash(page: Page) {
	const pixels = await page
		.locator(".desktop-wallpaper")
		.evaluate((c: HTMLCanvasElement) => c.toDataURL());
	return createHash("sha256").update(pixels).digest("hex");
}

test("a fresh tab paints the saved wallpaper, light and window layout together", async ({
	page,
	context,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	await page.locator(".window-about [data-close]").click();
	await page.locator('[data-app="blog"]').click();
	const blog = page.locator(".window-writing");
	await blog.locator("[data-drag]").press("ArrowRight");
	await blog.locator("[data-resize='se']").press("ArrowDown");
	await page.locator('[data-app="experiments"]').click();
	await page.getByRole("link", { name: /Wallpaper Studio/ }).click();
	const studio = page.locator(".window-wallpaper");
	const palette = await selectAnotherPalette(studio);
	await studio.locator("[data-seed]").click();
	await studio.locator('[data-pour="secondary"]').click();
	await studio.locator("[data-maximize]").click();
	await setTheme(page, "night");
	const bounds = await blog.boundingBox();
	const hash = await wallpaperHash(page);
	await page.close();

	const returning = await context.newPage();
	const gate = Promise.withResolvers<void>();
	await returning.route("**/*.js", async (route) => {
		await gate.promise;
		await route.continue();
	});
	await returning.goto("/", { waitUntil: "commit" });
	await expect(returning.locator("html")).toHaveAttribute("data-desktop-start", "restore");
	await expect(returning.locator(".world")).toBeHidden();
	gate.resolve();
	await expect(returning.locator("html")).toHaveClass("desktop-ready");
	await expect(returning.locator(".world")).toHaveAttribute("data-light-end", "night");
	await expect(returning.locator("[data-theme-switch]:visible")).toBeChecked();
	expect(await wallpaperHash(returning)).toBe(hash);
	await expect(returning.locator(".window-about")).toHaveCount(0);
	expect(await returning.locator(".window-writing").boundingBox()).toEqual(bounds);
	await expect(returning.locator(".window-wallpaper")).toHaveClass(/maximized/);
	await expect(
		returning.locator('.window-wallpaper [data-palette][aria-pressed="true"]'),
	).toHaveAttribute("data-palette", palette);
	await expect(returning.locator(".window-wallpaper")).toHaveClass(/active/);
	await returning.goto("/blog/");
	await expect(returning.locator(".window-writing")).toHaveClass(/active/);
	await expect(returning.locator(".window-wallpaper")).toBeVisible();
});

test("back navigation persists an empty desktop on the next visit", async ({ page, context }) => {
	await page.goto("/");
	const about = page.locator(".window-about");
	await about.locator("[data-drag]").press("ArrowRight");
	await about.locator("[data-resize='se']").press("ArrowUp");
	const bounds = await about.boundingBox();
	await page.locator(".window-about [data-close]").click();
	await page.locator('[data-app="blog"]').click();
	await expect(page.locator(".window-writing")).toBeVisible();
	await page.goBack();
	await expect(page.locator("#desktop [data-window]")).toHaveCount(0);
	const returning = await context.newPage();
	await returning.goto("/");
	await expect(returning.locator("html")).toHaveClass("desktop-ready");
	await expect(returning.locator("#desktop [data-window]")).toHaveCount(0);
	await returning.emulateMedia({ reducedMotion: "reduce" });
	await returning.locator('[data-app="about"]').click();
	await expect(returning.locator(".window-about")).toBeVisible();
	expect(await returning.locator(".window-about").boundingBox()).toEqual(bounds);
});

test("a window the visitor never moved reopens at its app's default size", async ({
	page,
	context,
}) => {
	await page.setViewportSize({ width: 1440, height: 720 });
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	await page.locator(".window-about [data-drag]").click();
	await page.close();
	const returning = await context.newPage();
	await returning.setViewportSize({ width: 1440, height: 900 });
	await returning.goto("/");
	await expect(returning.locator("html")).toHaveClass("desktop-ready");
	const fills = (node: HTMLElement) =>
		node.offsetTop === 0 && node.offsetHeight === node.parentElement?.clientHeight;
	expect(await returning.locator(".window-about").evaluate(fills)).toBe(true);
});

test("blocked storage leaves the desktop usable", async ({ page }) => {
	await page.addInitScript(() =>
		Object.defineProperty(window, "localStorage", {
			get() {
				throw new DOMException("Storage blocked", "SecurityError");
			},
		}),
	);
	await page.goto("/");
	await expect(page.locator(".window-about")).toBeVisible();
	await setTheme(page, "night");
	await page.locator('[data-app="experiments"]').click();
	await page.getByRole("link", { name: /Wallpaper Studio/ }).click();
	await selectAnotherPalette(page.locator(".window-wallpaper"));
});

test("a returning visitor's saved light migrates to the nearer end before the desktop mounts", async ({
	page,
}) => {
	await page.addInitScript(
		({ legacy }) => {
			if (!sessionStorage.length) {
				localStorage.setItem(legacy, "63.5");
				sessionStorage.setItem("seeded", "true");
			}
		},
		{ legacy: legacyLightKey },
	);
	await page.goto("/");
	await expect(page.locator("html")).toHaveAttribute("data-initial-light", "100");
	await expect(page.locator(".world")).toHaveAttribute("data-light-end", "night");
	await expect(page.locator("[data-theme-switch]:visible")).toBeChecked();
	expect(
		await page.evaluate(
			([current, legacy]) => [localStorage.getItem(current), localStorage.getItem(legacy)],
			[lightKey, legacyLightKey] as const,
		),
	).toEqual(["100", null]);
});

test("a light saved mid-dusk by the old slider opens at the nearer end", async ({ page }) => {
	await page.addInitScript(
		({ key }) => {
			if (!sessionStorage.length) {
				localStorage.setItem(key, "37.5");
				sessionStorage.setItem("seeded", "true");
			}
		},
		{ key: lightKey },
	);
	await page.goto("/");
	await expect(page.locator(".world")).toHaveAttribute("data-light-end", "day");
	await expect(page.locator("[data-theme-switch]:visible")).not.toBeChecked();
	expect(await page.evaluate((key) => localStorage.getItem(key), lightKey)).toBe("0");
});
