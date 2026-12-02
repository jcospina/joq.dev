/// <reference types="node" />
import process from "node:process";
import { expect, test } from "@playwright/test";
import { setTheme } from "./light";

test.skip(!process.env.PUBLISHING_FIXTURES, "Requires the test app fixture");

test("live hover and press change the recess without scaling the face or bouncing the switch", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/publishing-test-app/");
	const main = page.locator(".window-content");
	const save = main.getByRole("button", { name: "Increment" });
	const face = save.locator(".action-surface");
	await save.hover();
	await expect(face).toHaveCSS("--cut-pressure", "1");
	await expect(face).toHaveCSS("top", "0px");
	await page.mouse.down();
	await expect(face).toHaveCSS("--cut-pressure", "2");
	await expect(face).toHaveCSS("top", "0px");
	await page.mouse.move(0, 0);
	await page.mouse.up();
	await expect(face).toHaveCSS("--cut-pressure", "0");
	const toggle = main.getByRole("switch", { name: "Focus mode" });
	await expect(toggle).toHaveCSS("transition-timing-function", "ease-out", { pseudo: "before" });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await expect(face).toHaveCSS("transition-duration", "0s");
	await expect(toggle).toHaveCSS("transition-duration", "0s", { pseudo: "before" });
});

test("the locked dropdown and switch use the engraved recess in both themes", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/publishing-test-app/");
	const main = page.locator(".window-content");
	const trigger = main.getByRole("combobox", { name: "Reading layout" });
	const toggle = ".switch-track .switch-surface";
	for (const theme of ["day", "night"] as const) {
		await setTheme(page, theme);
		await trigger.press("ArrowDown");
		const menu = page.getByRole("listbox");
		const wall = theme === "day" ? /0px 2.2px 5.5px/ : /0px 3.75px 9.375px/;
		await expect(menu).toHaveCSS("box-shadow", wall);
		await expect(trigger.locator(".action-surface")).toHaveCSS("box-shadow", /0px 3.75px 9.375px/);
		await trigger.press("Escape");
		await expect(main.locator(toggle)).toHaveCSS("box-shadow", /0px 0.65px 1.625px/);
	}
});

test("secondary and destructive actions recess, and the quiet action keeps its fading face", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 720 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/publishing-test-app/");
	const main = page.locator(".window-content");
	for (const dark of [false, true]) {
		if (dark) {
			await page.getByRole("button", { name: "Menu" }).click();
			await page.getByRole("switch", { name: "Dark theme" }).check();
			await page.keyboard.press("Escape");
		}
		for (const intent of ["secondary", "quiet", "danger"]) {
			const selector = `[data-intent="${intent}"]:not(:disabled)`;
			const btn = main
				.locator(selector)
				.filter({ hasNot: page.locator("ui-select-value") })
				.first();
			const face = btn.locator(".action-surface");
			await btn.hover();
			await page.mouse.down();
			await expect(face).toHaveCSS("opacity", "1");
			await expect(face).toHaveCSS("inset", "0px");
			await expect(face).toHaveCSS("transition-duration", "0s");
			const depthProperty = intent === "quiet" ? "opacity" : "box-shadow";
			const pressed = await face.evaluate(
				(el, prop) => getComputedStyle(el).getPropertyValue(prop),
				depthProperty,
			);
			await page.mouse.move(0, 0);
			await page.mouse.up();
			await expect(face).not.toHaveCSS(depthProperty, pressed);
			await btn.focus();
			await btn.press("Shift+Tab");
			await page.keyboard.press("Tab");
			await expect(btn).toHaveCSS("outline-style", "solid");
		}
	}
	const quiet = main.locator('[data-intent="quiet"]');
	await quiet.locator(".action-label").evaluate((el) => {
		el.textContent = "Restore the previous saved workspace preferences";
	});
	expect(await quiet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
	await quiet.blur();
	await expect(quiet.locator(".action-surface")).toHaveCSS("opacity", "0");
	await page.emulateMedia({ forcedColors: "active" });
	await expect(quiet).toHaveCSS("border-style", "solid");
	await expect(quiet.locator(".action-surface")).toBeHidden();
});

test("selections share the accent glass wash, inset floors take field ink, and actions the page accent", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/publishing-test-app/");
	const pane = page.locator(".window-content");
	const primary = pane.getByRole("button", { name: "Increment" });
	const checked = pane.locator(".switch-track");
	const trigger = pane.getByRole("combobox", { name: "Reading layout" });
	const secondary = pane.getByRole("button", { name: "Preview" });
	const toggle = pane.getByRole("switch", { name: "Focus mode" });
	const property = (locator: typeof primary, name: string) =>
		locator.evaluate((el, key) => getComputedStyle(el).getPropertyValue(key).trim(), name);
	await toggle.press("Space");
	await expect(toggle).toBeChecked();
	await expect(trigger).toHaveCSS("border-radius", "12px");
	await expect(secondary).toHaveCSS("border-radius", "999px");
	for (const mode of ["day", "night"] as const) {
		await setTheme(page, mode);
		const selection = await property(checked, `--selection-${mode}`);
		expect(selection).toMatch(/\S/);
		expect(await property(checked, `--track-${mode}`)).toContain(selection);
		const ink = await property(trigger, `--field-ink-${mode}`);
		expect(await property(trigger, `--${mode}-face`)).toContain(ink);
		// Reduced transparency mixes the same pigment into an opaque face.
		expect(await property(primary, `--${mode}-face`)).toContain(
			await property(primary, `--accent-${mode}`),
		);
		expect(await property(secondary, `--${mode}-face`)).toContain(ink);
		await trigger.press("ArrowDown");
		const highlighted = page.getByRole("listbox").locator("[data-highlighted]");
		expect(await property(highlighted, `--field-${mode}`)).toContain(selection);
		await trigger.press("Escape");
	}
});
