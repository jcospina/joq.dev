import assert from "node:assert/strict";
import { expect, test } from "@playwright/test";

test("the photo dialogs arrive after the page instead of in its HTML", async ({ page }) => {
	const about = await (await page.request.get("/about/")).text();
	expect(about).not.toContain("<dialog");
	await page.goto("/about/");
	await expect(page.locator(".window-about dialog[data-photo]")).toHaveCount(3);
});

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
	await expect(page.locator("html")).toHaveCSS("overflow", "hidden");
	const frame = await viewer.locator(".about-snap").boundingBox();
	assert.ok(frame);
	expect(frame.x).toBeGreaterThanOrEqual(0);
	expect(frame.x + frame.width).toBeLessThanOrEqual(390);
	await page.keyboard.press("Escape");
	await expect(viewer).toHaveJSProperty("open", false);
	await expect(page.locator("html")).not.toHaveCSS("overflow", "hidden");
});

test("an open About photo disappears at once when it closes", async ({ page }) => {
	// Motion stays on: a fading frame would read as the photo coming back.
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/about/");
	const win = page.locator(".window-about.active");
	await expect(win).toHaveAttribute("data-client-state", "ready");
	await win.getByRole("button", { name: /^Enlarge photo: So you know/ }).click();
	const viewer = win.locator('dialog[data-photo="portrait"]');
	await expect(viewer).toHaveCSS("opacity", "1");
	const display = await viewer.evaluate((dialog: HTMLDialogElement) => {
		dialog.close();
		return getComputedStyle(dialog).display;
	});
	expect(display).toBe("none");
});
