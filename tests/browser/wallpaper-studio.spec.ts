import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { charts, inkChannels } from "../../src/apps/wallpaper/studio/controls";
import { selectAnotherPalette } from "./palette";

const art = async (page: Page) =>
	createHash("sha256")
		.update(
			await page.locator(".desktop-wallpaper").evaluate((c: HTMLCanvasElement) => c.toDataURL()),
		)
		.digest("hex");
const studioRoute = "/wallpaper-studio/";
test("studio uses the desktop window lifecycle and edits the wallpaper", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	await expect(page.locator('.desktop-dock [data-app="wallpaper"]')).toHaveCount(0);
	const original = await art(page);
	await page.locator('[data-app="experiments"]').click();
	await page.getByRole("link", { name: /Wallpaper Studio/ }).click();
	const win = page.locator("#desktop .window-wallpaper");
	await expect(win).toHaveAttribute("data-client-state", "ready");
	await expect(page).toHaveURL(studioRoute);
	expect(await art(page)).toBe(original);
	await win
		.locator("[data-map]:visible")
		.first()
		.click({ position: { x: 30, y: 34 } });
	await expect.poll(() => art(page)).not.toBe(original);
	const edited = await art(page);
	await win.locator("[data-maximize]").click();
	await expect(win).toHaveClass(/maximized/);
	await win.locator("[data-close]").click();
	await expect(win).toHaveCount(0);
	await page.locator('[data-app="experiments"]').click();
	await page.getByRole("link", { name: /Wallpaper Studio/ }).click();
	await expect(win).toHaveAttribute("data-client-state", "ready");
	expect(await art(page)).toBe(edited);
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
		const bar = studio.locator(`[data-ink-share="${key}"]`);
		const barWidth = async () => (await bar.boundingBox())?.width ?? 0;
		const before = Number.parseInt((await output.textContent()) ?? "", 10);
		const widthBefore = await barWidth();
		await well.click();
		const share = (await output.textContent()) ?? "";
		expect(Number.parseInt(share, 10)).toBeGreaterThan(before);
		await expect.poll(barWidth).toBeGreaterThan(widthBefore);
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
