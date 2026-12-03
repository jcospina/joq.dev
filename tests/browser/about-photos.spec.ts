import assert from "node:assert/strict";
import { expect, test } from "@playwright/test";

test("an About photo opens larger in the same frame and closes from its button or the backdrop", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/about/");
	const win = page.locator(".window-about.active");
	await expect(win).toHaveAttribute("data-client-state", "ready");
	const photo = win.getByRole("button", { name: "Enlarge photo: Tarta vasca" });
	const viewer = win.locator('dialog[data-photo="tarta-vasca"]');
	const close = viewer.getByRole("button", { name: "Close photo" });

	await photo.click();
	await expect(viewer).toHaveJSProperty("open", true);
	await expect(close).toBeFocused();
	await expect(viewer.locator("figcaption")).toHaveText("Tarta vasca");
	const large = await viewer.locator(".about-snap").boundingBox();
	const small = await photo.locator("xpath=ancestor::figure").boundingBox();
	assert.ok(large && small);
	expect(large.width).toBeGreaterThan(small.width * 2);

	await close.click();
	await expect(viewer).toHaveJSProperty("open", false);
	await expect(photo).toBeFocused();

	await photo.click();
	await expect(viewer).toHaveJSProperty("open", true);
	await page.mouse.click(4, 4);
	await expect(viewer).toHaveJSProperty("open", false);
});

test("Escape closes an open photo before it restores a full-screen About window", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/about/");
	const win = page.locator(".window-about.active");
	await expect(win).toHaveAttribute("data-client-state", "ready");
	await win.locator("[data-maximize]").click();
	await expect(win).toHaveClass(/maximized/);
	await win.getByRole("button", { name: /^Enlarge photo: So you know/ }).click();
	const viewer = win.locator('dialog[data-photo="portrait"]');
	await expect(viewer).toHaveJSProperty("open", true);
	await page.keyboard.press("Escape");
	await expect(viewer).toHaveJSProperty("open", false);
	await expect(win).toHaveClass(/maximized/);
	await page.keyboard.press("Escape");
	await expect(win).not.toHaveClass(/maximized/);
});

test("on a phone an open About photo holds the page still", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/about/");
	const win = page.locator(".window-about");
	await expect(win).toHaveAttribute("data-client-state", "ready");
	await win.getByRole("button", { name: "Enlarge photo: Favourite stories" }).click();
	const viewer = win.locator('dialog[data-photo="stories"]');
	await expect(viewer).toHaveJSProperty("open", true);
	const wheelScrollsPage = async () => {
		const before = await page.evaluate(() => scrollY);
		await page.mouse.wheel(0, before > 0 ? -400 : 400);
		await page.evaluate(
			() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
		);
		return (await page.evaluate(() => scrollY)) !== before;
	};
	expect(await wheelScrollsPage()).toBe(false);
	const frame = await viewer.locator(".about-snap").boundingBox();
	assert.ok(frame);
	expect(frame.x).toBeGreaterThanOrEqual(0);
	expect(frame.x + frame.width).toBeLessThanOrEqual(390);
	await page.keyboard.press("Escape");
	await expect(viewer).toHaveJSProperty("open", false);
	expect(await wheelScrollsPage()).toBe(true);
});

test("an open About photo disappears at once when it closes", async ({ page }) => {
	// Motion stays on: a fading frame would read as the photo coming back.
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/about/");
	const win = page.locator(".window-about.active");
	await expect(win).toHaveAttribute("data-client-state", "ready");
	await win.getByRole("button", { name: /^Enlarge photo: So you know/ }).click();
	const viewer = win.locator('dialog[data-photo="portrait"]');
	await expect(viewer).toBeVisible();
	const shownAfterClose = await viewer.evaluate((dialog: HTMLDialogElement) => {
		dialog.close();
		return dialog.checkVisibility({ opacityProperty: true, visibilityProperty: true });
	});
	expect(shownAfterClose).toBe(false);
});
