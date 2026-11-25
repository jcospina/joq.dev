import assert from "node:assert/strict";
import { expect, test } from "@playwright/test";

for (const [width, height] of [
	[1440, 900],
	[1025, 480],
] as const) {
	test(`a titled window right-aligns its title opposite the window controls at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height });
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/about/");
		await expect(page.locator("html")).toHaveClass("desktop-ready");
		const win = page.locator(".window-about");
		const close = await win.locator("[data-close]").boundingBox();
		const maximize = await win.locator("[data-maximize]").boundingBox();
		const title = await win.locator("[data-drag]").getByRole("heading").boundingBox();
		const frame = await win.boundingBox();
		assert.ok(close && maximize && title && frame);
		expect(close.x + close.width).toBeLessThanOrEqual(maximize.x);
		expect(maximize.x + maximize.width).toBeLessThanOrEqual(title.x);
		expect(frame.x + frame.width - (title.x + title.width)).toBeCloseTo(close.x - frame.x, 0);
		expect(title.x).toBeGreaterThan(frame.x + frame.width / 2);
	});
}
