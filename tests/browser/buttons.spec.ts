import { expect, type Locator, test } from "@playwright/test";
import { setTheme } from "./light";

// Resolve any computed color syntax through a canvas, then take WCAG relative luminance.
const luminance = (locator: Locator) =>
	locator.evaluate((el) => {
		const context = new OffscreenCanvas(1, 1).getContext("2d");
		if (!context) {
			throw new Error("Missing color canvas");
		}
		context.fillStyle = getComputedStyle(el).color;
		context.fillRect(0, 0, 1, 1);
		const [r, g, b] = Array.from(context.getImageData(0, 0, 1, 1).data).map((value) => {
			const s = value / 255;
			return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
	});

test("buttons share one pill shape; icon-only buttons are circles and resize edges keep their corner", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	const close = page.locator(".window-about [data-close]");
	await expect(close).toHaveCSS("border-radius", "999px");
	const box = await close.boundingBox();
	expect(box?.width).toBeCloseTo(box?.height ?? 0, 0);
	await expect(page.locator('.window-about [data-resize="se"]')).toHaveCSS("border-radius", "12px");
	// The About letter has no text button; the 404 page keeps a primary one on the desktop.
	await page.goto("/status/404/");
	await expect(page.locator('.window-not-found .action[data-intent="primary"]')).toHaveCSS(
		"border-radius",
		"999px",
	);
});

test("the primary leads the secondary in luminance, not only in hue, by day and at night", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/missing-page/");
	const actions = page.locator(".status-actions .action");
	const primary = actions.first();
	const secondary = actions.nth(1);
	await expect(primary).toHaveAttribute("data-intent", "primary");
	await expect(secondary).toHaveAttribute("data-intent", "secondary");
	await expect(secondary).toHaveCSS("font-weight", "500");
	await expect(primary).toHaveCSS("color-scheme", "light");
	expect(await luminance(primary)).toBeLessThan(await luminance(secondary));
	await setTheme(page, "night");
	await expect(primary).toHaveCSS("color-scheme", "dark");
	await expect(secondary).toHaveCSS("color-scheme", "dark");
	expect(await luminance(primary)).toBeGreaterThan(await luminance(secondary));
});
