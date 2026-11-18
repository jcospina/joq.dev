import { createHash } from "node:crypto";
import { expect, type Locator, test } from "@playwright/test";

test("the visible wallpaper follows the slider and restores the same drawing", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/lab/");
	const wallpaper = page.locator(".desktop-wallpaper");
	const sample = async () => {
		await expect(wallpaper).toHaveAttribute("width", "1440");
		// Sample exposed wallpaper clear of the lab window and desktop controls.
		return page.screenshot({ clip: { x: 900, y: 180, width: 180, height: 140 } });
	};
	const day = await sample();
	await page.locator("#daylight").fill("50");
	const sunset = await sample();
	expect(sunset.equals(day)).toBe(false);
	await page.locator('[data-light-to="100"]').click();
	const night = await sample();
	expect(night.equals(sunset)).toBe(false);
	expect(night.equals(day)).toBe(false);
	await page.reload();
	expect((await sample()).equals(night)).toBe(true);
	await page.locator('[data-light-to="0"]').click();
	expect((await sample()).equals(day)).toBe(true);
});

test("the live lab uses the production desktop and window material", async ({ page }) => {
	const media = await page.context().newCDPSession(page);
	await media.send("Emulation.setEmulatedMedia", {
		features: [
			{ name: "prefers-reduced-motion", value: "reduce" },
			{ name: "prefers-reduced-transparency", value: "no-preference" },
		],
	});
	await page.goto("/");
	const win = page.locator(".window-about");
	await expect(win).toHaveCSS("backdrop-filter", "blur(30px) saturate(1.5)");
	await expect(win).toHaveCSS("background-image", /radial-gradient\(circle/, { pseudo: "after" });
	await expect(win).not.toHaveCSS("box-shadow", /inset/);
	await expect(win).toHaveCSS("border-top-width", "0px", { pseudo: "after" });
	await expect(win).toHaveCSS("box-shadow", "none", { pseudo: "after" });
	for (const side of ["day", "night"])
		await expect(win).toHaveCSS(`--glass-${side}-opacity`, "50%");
	const content = win.locator(".window-content");
	await expect(content).toHaveCSS("border-radius", "16px");
	await expect(content).toHaveCSS("box-shadow", /0px 0\.9px 2\.7px -0\.3px inset/);
	await expect(content).toHaveCSS("margin", "2px 12px 12px");

	await page.goto("/lab/");
	await expect(page.locator("iframe")).toHaveCount(0);
	const specimen = page.getByRole("region", { name: "Design lab", exact: true });
	await expect(specimen.getByText("No active experiment.")).toBeVisible();
	await expect(page.locator("wallpaper-controls, .lab-reopen, .lab-wallpaper")).toHaveCount(0);
	await expect(specimen.locator(".window-content")).toHaveCSS("margin", "2px 12px 12px");
	for (const side of ["day", "night"])
		await expect(specimen.locator(".window-content")).toHaveCSS(`--${side}-surface`, "transparent");
	await expect(specimen).toHaveCSS("backdrop-filter", "blur(30px) saturate(1.5)");
	await media.send("Emulation.setEmulatedMedia", {
		features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
	});
	await expect(specimen).toHaveCSS("--glass-day-opacity", "100%");
	await page.locator('[data-app="notes"]').click();
	await expect(page.locator(".window-notes")).toBeVisible();
	await expect(page).toHaveURL(/\/lab\/$/);
	await expect(specimen).toHaveCSS("--glass-night-opacity", "100%");
});

test("the cleared lab shows the main desktop wallpaper across viewport sizes", async ({
	page,
	context,
}) => {
	const lab = await context.newPage();
	await page.goto("/notes/");
	await lab.goto("/lab/?seed=6381");
	await expect(page.locator("wallpaper-controls, .lab-reopen")).toHaveCount(0);
	const desktopArt = page.locator(".desktop-wallpaper");
	const labArt = lab.locator(".desktop-wallpaper");
	const hash = async (canvas: Locator) =>
		createHash("sha256")
			.update(await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL()))
			.digest("hex");
	for (const size of [
		{ width: 1280, height: 800 },
		{ width: 390, height: 844 },
	]) {
		await Promise.all([page.setViewportSize(size), lab.setViewportSize(size)]);
		for (const canvas of [desktopArt, labArt])
			await expect(canvas).toHaveAttribute("width", String(size.width));
		expect(await hash(desktopArt)).toBe(await hash(labArt));
	}
});
