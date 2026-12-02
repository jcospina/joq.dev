import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { charts, inkChannels } from "../../src/apps/wallpaper/studio/controls";
import { paintLight, setTheme } from "./light";
import { selectAnotherPalette } from "./palette";

const art = async (page: Page) =>
	createHash("sha256")
		.update(
			await page.locator(".desktop-wallpaper").evaluate((c: HTMLCanvasElement) => c.toDataURL()),
		)
		.digest("hex");
const studioRoute = "/wallpaper-studio/";
test("studio uses the desktop window lifecycle and edits the wallpaper beneath the glass", async ({
	page,
}) => {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send("Emulation.setEmulatedMedia", {
		features: [
			{ name: "prefers-reduced-transparency", value: "no-preference" },
			{ name: "prefers-reduced-motion", value: "reduce" },
		],
	});
	await page.goto("/");
	await expect(page.locator(".desktop-wallpaper")).toHaveAttribute(
		"width",
		String(page.viewportSize()?.width),
	);
	await expect(page.locator('.desktop-dock [data-app="wallpaper"]')).toHaveCount(0);
	const original = await art(page);
	// Sample exposed header glass beyond the app track and before the centered commands.
	const x = await page
		.locator(".desktop-dock")
		.evaluate((dock) => Math.ceil(dock.getBoundingClientRect().right) + 16);
	const strip = () => page.screenshot({ clip: { x, y: 2, width: 80, height: 42 } });
	const glass = await strip();
	await page.locator('[data-app="experiments"]').click();
	await page.getByRole("link", { name: /Wallpaper Studio/ }).click();
	const win = page.locator("#desktop .window-wallpaper");
	await expect(win).toHaveAttribute("data-client-state", "ready");
	await expect(page).toHaveURL(studioRoute);
	const command = page.locator("[data-app-slot]").getByRole("button", { name: "New seed" });
	await expect(command).toHaveCSS("border-width", "0px");
	await expect(command).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
	expect(await art(page)).toBe(original);
	expect(await strip()).toEqual(glass);
	await expect(win.locator("input[type=range]")).toHaveCount(0);
	await win
		.locator("[data-map]:visible")
		.first()
		.click({ position: { x: 30, y: 34 } });
	await expect.poll(() => art(page)).not.toBe(original);
	expect(await strip()).not.toEqual(glass);
	const edited = await art(page);
	await win.locator("[data-maximize]").click();
	await expect(win).toHaveClass(/maximized/);
	await win.locator("[data-close]").click();
	await expect(win).toHaveCount(0);
	await expect(page.getByRole("group", { name: "Window layouts" })).toHaveCount(0);
	await page.locator('[data-app="experiments"]').click();
	await page.getByRole("link", { name: /Wallpaper Studio/ }).click();
	await expect(win).toHaveAttribute("data-client-state", "ready");
	expect(await art(page)).toBe(edited);
	await expect(win.locator("[data-compare]")).toHaveCount(0);
	await win.locator("[data-undo]").click();
	await expect.poll(() => art(page)).toBe(original);
});
test("every chart pair and the ink table change the shared composition", async ({ page }) => {
	await page.goto(studioRoute);
	const win = page.locator(".window-wallpaper");
	await expect(win).toHaveAttribute("data-client-state", "ready");
	const groups = win.locator("[data-group]");
	await expect(groups).toHaveCount(charts.length);
	for (const group of await groups.all()) {
		const select = group.getByRole("combobox");
		for (let i = 0; i < (await select.locator("option").count()); i++) {
			await select.selectOption({ index: i });
			const before = await art(page);
			const map = group.locator("[data-map]:visible");
			await map.press("ArrowRight");
			await map.press("ArrowUp");
			await expect.poll(() => art(page)).not.toBe(before);
		}
	}
	const before = await art(page);
	await win.locator('[data-pour="secondary"]').click();
	await expect.poll(() => art(page)).not.toBe(before);
	const beforePalette = await art(page);
	await selectAnotherPalette(win);
	await expect.poll(() => art(page)).not.toBe(beforePalette);
	await paintLight(page, 43);
	const download = page.waitForEvent("download");
	await win.locator("[data-save]").click();
	const file = await download;
	const bytes = await readFile((await file.path()) ?? "");
	expect({ width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }).toEqual(
		page.viewportSize(),
	);
});

test("the featured chart can be swapped without changing the wallpaper", async ({ page }) => {
	await page.goto(studioRoute);
	const win = page.locator(".window-wallpaper");
	await expect(win).toHaveAttribute("data-client-state", "ready");
	await expect(page.getByRole("group", { name: "Window layouts" })).toHaveCount(0);
	const featured = win.locator("[data-group][data-featured]");
	await expect(featured).toHaveCount(1);
	const next = win.locator("[data-group]:not([data-featured]) [data-promote]").first();
	const target = await next.getAttribute("data-promote");
	if (!target) {
		throw new Error("Expected a chart to promote");
	}
	const before = await art(page);
	await next.click();
	await expect(featured).toHaveAttribute("data-group", target);
	await expect(featured.locator("[data-promote]")).toHaveAttribute("aria-pressed", "true");
	expect(await art(page)).toBe(before);
});

test("chart grounds and ink glass follow desktop lighting and the active inks", async ({
	page,
}) => {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send("Emulation.setEmulatedMedia", {
		features: [{ name: "prefers-reduced-transparency", value: "no-preference" }],
	});
	await page.goto(studioRoute);
	const win = page.locator(".window-wallpaper");
	await expect(win).toHaveAttribute("data-client-state", "ready");
	const map = win.locator("[data-map]:visible").first();
	const tray = win.getByRole("region", { name: "Ink Table" });
	const wash = () => map.evaluate((el) => getComputedStyle(el, "::before").backgroundColor);
	const day = await map.screenshot();
	const originalWash = await wash();
	await selectAnotherPalette(win);
	await expect.poll(wash).not.toBe(originalWash);
	await setTheme(page, "night");
	await expect(map).toHaveCSS("color-scheme", "dark");
	await expect(tray).toHaveCSS("color-scheme", "dark");
	await expect(tray).toHaveCSS("backdrop-filter", /blur\(/);
	await expect(tray).toHaveCSS("background-image", /radial-gradient/);
	await win.locator("[data-undo]").click();
	await expect.poll(wash).toBe(originalWash);
	expect(await map.screenshot()).not.toEqual(day);
	const save = win.locator("[data-save]");
	const box = await save.boundingBox();
	const glyph = await save.locator(".control-mark").boundingBox();
	if (!box || !glyph) {
		throw new Error("Download control must be visible");
	}
	expect(Math.abs(box.x + box.width / 2 - glyph.x - glyph.width / 2)).toBeLessThan(1);
});

test("PNG exports follow changes to each desktop twilight setting", async ({ page }) => {
	await page.goto(studioRoute);
	await expect(page.locator(".window-wallpaper")).toHaveAttribute("data-client-state", "ready");
	await paintLight(page, 43);
	const world = page.locator(".world");
	const gradient = () => world.evaluate((el) => getComputedStyle(el).backgroundImage);
	const exportPng = async () => {
		const download = page.waitForEvent("download");
		await page.locator("[data-save]").click();
		return readFile((await (await download).path()) ?? "");
	};
	let previousGradient = await gradient();
	let previousPng = await exportPng();
	for (const property of ["--twilight-span-fraction", "--twilight-gold-stop"]) {
		await world.evaluate((el, name) => el.style.setProperty(name, "0.25"), property);
		const currentGradient = await gradient();
		const currentPng = await exportPng();
		expect(currentGradient).not.toBe(previousGradient);
		expect(currentPng.equals(previousPng)).toBe(false);
		previousGradient = currentGradient;
		previousPng = currentPng;
	}
});

test("pouring each ink increases its displayed share and matching mixture bar", async ({
	page,
}) => {
	await page.goto(studioRoute);
	const studio = page.locator(".window-wallpaper");
	await expect(studio).toHaveAttribute("data-client-state", "ready");
	const wells = studio.locator("button[data-pour]");
	await expect(wells).toHaveCount(inkChannels.length);
	for (const well of await wells.all()) {
		const key = await well.getAttribute("data-pour");
		const output = well.locator("output");
		const before = Number.parseInt((await output.textContent()) ?? "", 10);
		await well.click();
		const share = (await output.textContent()) ?? "";
		expect(Number.parseInt(share, 10)).toBeGreaterThan(before);
		const bar = studio.locator(`[data-ink-share="${key}"]`);
		expect(await bar.evaluate((el: HTMLElement) => el.style.width)).toBe(share);
	}
});

test("switching from Reader to Studio and back hands commands to the active window", async ({
	page,
}) => {
	await page.goto("/blog/the-craft-still-lives/");
	const toolbar = page.locator("[data-app-slot]");
	const sage = toolbar.getByRole("button", { name: "Sage tone" });
	await sage.click();
	await page.locator('[data-app="experiments"]').click();
	await page.getByRole("link", { name: /Wallpaper Studio/ }).click();
	const undo = toolbar.getByRole("button", { name: "Undo" });
	await expect(undo).toBeDisabled();
	await expect(sage).toHaveCount(0);
	const original = await art(page);
	await toolbar.getByRole("button", { name: "New seed" }).click();
	await expect.poll(() => art(page)).not.toBe(original);
	await undo.click();
	await expect.poll(() => art(page)).toBe(original);
	await expect(undo).toBeDisabled();

	await page.keyboard.press("F6");
	await page.locator(".window-article [data-maximize]").click();
	await page.setViewportSize({ width: 1050, height: 820 });
	await toolbar.getByRole("button", { name: "Reading settings" }).click();
	const sheet = page.locator(".window-article .page-sheet");
	await expect(sheet).toBeVisible();
	await page.keyboard.press("Shift+F6");
	await expect(sheet).toBeHidden();
	await expect(undo).toBeVisible();
	await page.locator(".window-wallpaper [data-close]").click();
	await expect(undo).toHaveCount(0);
	await expect(sage).toHaveAttribute("aria-pressed", "true");
	await toolbar.getByRole("button", { name: "Paper tone" }).click();
	await expect(page.locator(".window-article")).toHaveAttribute("data-tone", "paper");
});
