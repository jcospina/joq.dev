import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";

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
	await expect(page.locator(".desktop-wallpaper")).toHaveAttribute("width", "1440");
	const original = await art(page);
	const strip = () => page.screenshot({ clip: { x: 200, y: 2, width: 320, height: 42 } });
	const glass = await strip();
	await page.getByRole("button", { name: "Open Wallpaper Studio" }).click();
	const win = page.locator("#desktop .window-wallpaper");
	await expect(win).toHaveAttribute("data-client-state", "ready");
	await expect(page).toHaveURL(studioRoute);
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
	await page.getByRole("button", { name: "Open Wallpaper Studio" }).click();
	await expect(win).toHaveAttribute("data-client-state", "ready");
	expect(await art(page)).toBe(edited);
	await expect(win.locator("[data-compare]")).toHaveCount(0);
	await win.getByRole("button", { name: "Undo" }).click();
	await expect.poll(() => art(page)).toBe(original);
});
test("every chart pair and the ink table change the shared composition", async ({ page }) => {
	await page.goto(studioRoute);
	const win = page.locator(".window-wallpaper");
	await expect(win).toHaveAttribute("data-client-state", "ready");
	for (const group of await win.locator("[data-group]").all()) {
		const select = group.getByRole("combobox");
		for (let i = 0; i < (await select.locator("option").count()); i++) {
			await select.selectOption(String(i));
			const before = await art(page);
			const map = group.locator("[data-map]:visible");
			await map.press("ArrowRight");
			await map.press("ArrowUp");
			await expect.poll(() => art(page)).not.toBe(before);
		}
	}
	const before = await art(page);
	await win.getByRole("button", { name: "Pour accent ink" }).click();
	await expect.poll(() => art(page)).not.toBe(before);
	await win.getByRole("button", { name: "Pelagic palette" }).click();
	await page.locator("#daylight").fill("43");
	const download = page.waitForEvent("download");
	await win.getByRole("button", { name: "Download PNG" }).click();
	const file = await download;
	const bytes = await readFile((await file.path()) ?? "");
	expect(bytes.readUInt32BE(16)).toBe(1440);
	expect(bytes.readUInt32BE(20)).toBe(900);
});

test("the featured chart can be swapped without changing the wallpaper", async ({ page }) => {
	await page.goto(studioRoute);
	const win = page.getByRole("region", { name: "Wallpaper Studio", exact: true });
	await expect(win).toHaveAttribute("data-client-state", "ready");
	await expect(page.getByRole("group", { name: "Window layouts" })).toHaveCount(0);
	await expect(win.locator("[data-map]")).toHaveCount(4);
	const featured = win.locator("[data-featured]");
	await expect(featured).toHaveAccessibleName("Strands");
	const before = await art(page);
	await win.getByRole("button", { name: "Expand Waves" }).click();
	await expect(featured).toHaveAccessibleName("Waves");
	expect(await art(page)).toBe(before);
	await expect(
		page
			.getByRole("navigation", { name: "Dock" })
			.getByRole("button", { name: "Focus Wallpaper Studio" })
			.locator(".app-glyph"),
	).toHaveCSS("mask-image", /paint-brush-duotone/);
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
	await win.getByRole("button", { name: "Orchid palette" }).click();
	await expect.poll(wash).not.toBe(originalWash);
	await page.locator("#daylight").fill("100");
	await expect(map).toHaveCSS("color-scheme", "dark");
	await expect(tray).toHaveCSS("color-scheme", "dark");
	await expect(tray).toHaveCSS("backdrop-filter", /blur\(/);
	await expect(tray).toHaveCSS("background-image", /radial-gradient/);
	await win.getByRole("button", { name: "Undo" }).click();
	await expect.poll(wash).toBe(originalWash);
	expect(await map.screenshot()).not.toEqual(day);
	const save = win.getByRole("button", { name: "Download PNG" });
	const box = await save.boundingBox();
	const glyph = await save.locator(".control-mark").boundingBox();
	if (!box || !glyph) {
		throw new Error("Download control must be visible");
	}
	expect(Math.abs(box.x + box.width / 2 - glyph.x - glyph.width / 2)).toBeLessThan(1);
});

test("PNG exports follow changes to each desktop twilight setting", async ({ page }) => {
	await page.goto(studioRoute);
	await page.locator("#daylight").fill("43");
	const world = page.locator(".world");
	const gradient = () => world.evaluate((el) => getComputedStyle(el).backgroundImage);
	const exportPng = async () => {
		const download = page.waitForEvent("download");
		await page.getByRole("button", { name: "Download PNG" }).click();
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
	const studio = page.getByRole("region", { name: "Wallpaper Studio", exact: true });
	await expect(studio).toHaveAttribute("data-client-state", "ready");
	for (const [label, key] of [
		["primary", "primary"],
		["accent", "secondary"],
		["base", "base"],
	]) {
		const well = studio.getByRole("button", { name: `Pour ${label} ink` });
		const output = well.locator("output");
		const before = Number.parseInt((await output.textContent()) ?? "", 10);
		await well.click();
		const share = (await output.textContent()) ?? "";
		expect(Number.parseInt(share, 10)).toBeGreaterThan(before);
		const bar = studio.locator(`[data-ink-share="${key}"]`);
		expect(await bar.evaluate((el: HTMLElement) => el.style.width)).toBe(share);
	}
});
