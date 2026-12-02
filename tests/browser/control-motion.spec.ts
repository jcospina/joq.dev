import { expect, test } from "@playwright/test";
import { paintLight, setTheme } from "./light";

function glassGeometry(surface: Element) {
	const button = surface.parentElement;
	if (!button) {
		throw new Error("Glass has no control");
	}
	const rect = surface.getBoundingClientRect();
	const parent = button.getBoundingClientRect();
	return [
		Math.round((rect.width / parent.width) * 200) / 200,
		Math.abs(Math.round(rect.x + rect.width / 2 - parent.x - parent.width / 2)),
		Math.abs(Math.round(rect.y + rect.height / 2 - parent.y - parent.height / 2)),
	];
}

test("Desktop action buttons engrave the fixed face and honor reduced motion", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/status/404/");
	const action = page.locator('.window-not-found .action[data-intent="primary"]');
	await action.hover();
	await expect(action).toHaveCSS("--cut-pressure", "1");
	await expect(action).toHaveCSS("transform", "none");
	await page.mouse.down();
	await expect(action).toHaveCSS("--cut-pressure", "2");
	await expect
		.poll(() => action.locator(".action-surface").evaluate(glassGeometry))
		.toEqual([1, 0, 0]);
	await page.emulateMedia({ reducedMotion: "reduce" });
	await expect(action).toHaveCSS("transform", "none");
	await page.mouse.move(0, 0);
	await page.mouse.up();
});

test("the recessed primary floor follows the desktop light boundary across a single button", async ({
	page,
}) => {
	const media = await page.context().newCDPSession(page);
	await media.send("Emulation.setEmulatedMedia", {
		features: [
			{ name: "prefers-reduced-motion", value: "reduce" },
			{ name: "prefers-reduced-transparency", value: "no-preference" },
		],
	});
	await page.goto("/status/404/");
	const save = page.locator('.window-not-found .action[data-intent="primary"]');
	await save.scrollIntoViewIfNeeded();
	// Full night covers everything, so the boundary's reach is measured at half light.
	await paintLight(page, 50);
	const middle = await save.evaluate((button) => {
		const css = getComputedStyle(button);
		const x = button.clientWidth / 2 - Number.parseFloat(css.getPropertyValue("--lit-x"));
		const y = button.clientHeight / 4 - Number.parseFloat(css.getPropertyValue("--lit-y"));
		// Round to a tenth of a percent so the boundary lands on the button's middle.
		const percent =
			(50 * Math.hypot(x, y)) / Number.parseFloat(css.getPropertyValue("--night-radius"));
		return Math.round(percent * 10) / 10;
	});
	await paintLight(page, middle);
	await expect(save.locator(".action-surface")).toHaveCSS("backdrop-filter", /blur\(30px\)/);
	await expect(save.locator(".action-surface")).toHaveCSS(
		"background-image",
		/radial-gradient.*\/ 0\.12\).*\/ 0\.14\)/,
	);
	const screenshot = await save.screenshot();
	const samples = await page.evaluate(async (base64) => {
		const source = await fetch(`data:image/png;base64,${base64}`);
		const bitmap = await createImageBitmap(await source.blob());
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		const context = canvas.getContext("2d");
		if (!context) {
			throw new Error("Missing screenshot canvas");
		}
		context.drawImage(bitmap, 0, 0);
		return [0.25, 0.75].map((fraction) => {
			const pixel = context.getImageData(
				Math.floor(bitmap.width * fraction),
				Math.floor(bitmap.height / 4),
				1,
				1,
			).data;
			return Number(pixel[1]);
		});
	}, screenshot.toString("base64"));
	// The cut's dark night floor lies inside the radial night field, its pale day floor outside.
	expect(samples[0]).toBeLessThan(140);
	expect(samples[1]).toBeGreaterThan(160);
});

test("window icon buttons show translucent glass during a press and clear after release", async ({
	page,
}) => {
	const media = await page.context().newCDPSession(page);
	await media.send("Emulation.setEmulatedMedia", {
		features: [
			{ name: "prefers-reduced-motion", value: "reduce" },
			{ name: "prefers-reduced-transparency", value: "no-preference" },
		],
	});
	await page.goto("/");
	const maximize = page.locator(".window-about [data-maximize]");
	const face = maximize.locator(".action-surface");
	for (const theme of ["day", "night"] as const) {
		await setTheme(page, theme);
		await maximize.hover();
		await expect(face).toHaveCSS("opacity", "0.5");
		await page.mouse.down();
		await expect(face).toHaveCSS("opacity", "1");
		await expect(face).toHaveCSS("background-image", /radial-gradient.*\/ 0\.38/);
		await expect(face).toHaveCSS("backdrop-filter", /blur\(30px\) saturate\(1\.5\)/);
		await page.mouse.up();
		await page.mouse.move(0, 0);
		await expect(face).toHaveCSS("opacity", "0");
	}
});
