import { createHash } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";

import { setTheme } from "./light";
import { selectAnotherPalette } from "./palette";

async function wallpaperHash(page: Page) {
	const pixels = await page
		.locator(".desktop-wallpaper")
		.evaluate((c: HTMLCanvasElement) => c.toDataURL());
	return createHash("sha256").update(pixels).digest("hex");
}

test("a fresh tab paints the saved wallpaper and light together", async ({ page, context }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	await page.locator('[data-app="experiments"]').click();
	await page.getByRole("link", { name: /Wallpaper Studio/ }).click();
	const studio = page.locator(".window-wallpaper");
	const palette = await selectAnotherPalette(studio);
	await studio.locator("[data-seed]").click();
	await studio.locator('[data-pour="secondary"]').click();
	await setTheme(page, "night");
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
	await returning.locator('[data-app="experiments"]').click();
	await returning.getByRole("link", { name: /Wallpaper Studio/ }).click();
	await expect(
		returning.locator('.window-wallpaper [data-palette][aria-pressed="true"]'),
	).toHaveAttribute("data-palette", palette);
});

test("a new visit opens only the linked page, whatever was open before", async ({
	page,
	context,
}) => {
	await page.goto("/");
	await page.locator('[data-app="blog"]').click();
	await page.locator('[data-app="experiments"]').click();
	await expect(page.locator("#desktop [data-window]")).toHaveCount(3);
	await page.close();
	const returning = await context.newPage();
	await returning.goto("/blog/");
	await expect(returning.locator("html")).toHaveClass("desktop-ready");
	await expect(returning.locator("#desktop [data-window]")).toHaveCount(1);
	await expect(returning.locator(".window-writing")).toBeVisible();
});

test("a reload lets a window the visitor never moved take its app's default size", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 720 });
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	await page.locator(".window-about [data-drag]").click();
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.reload();
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	const fills = (node: HTMLElement) =>
		node.offsetTop === 0 && node.offsetHeight === node.parentElement?.clientHeight;
	expect(await page.locator(".window-about").evaluate(fills)).toBe(true);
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
