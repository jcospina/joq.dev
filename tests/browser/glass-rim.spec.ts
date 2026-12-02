import { type CDPSession, expect, test } from "@playwright/test";
import { paletteAt } from "../../src/site/appearance/palette";

const setTransparency = (session: CDPSession, value: string) =>
	session.send("Emulation.setEmulatedMedia", {
		features: [
			{ name: "prefers-reduced-motion", value: "reduce" },
			{ name: "prefers-reduced-transparency", value },
		],
	});

test("the soda-lime rim draws on the GPU around desktop glass and steps aside for reduced transparency", async ({
	page,
}) => {
	const media = await page.context().newCDPSession(page);
	await setTransparency(media, "no-preference");
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass(/desktop-ready/);
	const frame = page.locator(".window-about > .glass-lens");
	const header = page.locator(".world-bar > .glass-lens");
	for (const lens of [frame, header]) {
		await expect(lens).toHaveAttribute("data-gpu", "");
		await expect(lens.locator("canvas")).toBeVisible();
		await expect(lens).toHaveAttribute("aria-hidden", "true");
	}
	// The lens never takes input from the window beneath it.
	await expect(frame).toHaveCSS("pointer-events", "none");
	// The face keeps blurring the real backdrop; the lens only draws the rim.
	await expect(page.locator(".window-about")).toHaveCSS(
		"backdrop-filter",
		"blur(8px) saturate(1.5)",
		{ pseudo: "before" },
	);

	await setTransparency(media, "reduce");
	await expect(frame).not.toHaveAttribute("data-gpu");
	await expect(frame.locator("canvas")).toBeHidden();
	await expect(page.locator(".window-about")).toHaveCSS(
		"background-image",
		/color\(srgb [\d. ]+\).*color\(srgb [\d. ]+\)/,
		{ pseudo: "before" },
	);
});

test("the rim follows each frame of the theme switch before it paints, without another interaction", async ({
	page,
}) => {
	const media = await page.context().newCDPSession(page);
	await setTransparency(media, "no-preference");
	await page.goto("/");
	for (const lens of [".window-about > .glass-lens", ".world-bar > .glass-lens"]) {
		await expect(page.locator(lens)).toHaveAttribute("data-gpu", "");
	}
	const frames = [100, 50, 0].map((value) => ({
		palette: paletteAt(value),
		progress: value / 100,
	}));
	const draws = await page.evaluate(async (frames) => {
		const proto = WebGL2RenderingContext.prototype;
		const drawArrays = proto.drawArrays;
		let count = 0;
		proto.drawArrays = function (this: WebGL2RenderingContext, ...args) {
			if (this.canvas instanceof HTMLCanvasElement && this.canvas.closest(".glass-lens")) {
				count++;
			}
			return drawArrays.apply(this, args);
		};
		const world = document.querySelector<HTMLElement>(".world");
		const counts: number[] = [];
		for (const { palette, progress } of frames) {
			const before = count;
			// One animation frame of the light, painted as light.ts paints it.
			for (const [key, color] of Object.entries(palette)) {
				world?.style.setProperty(`--${key}`, color);
			}
			world?.style.setProperty("--light-progress", String(progress));
			world?.dispatchEvent(new Event("illuminationchange"));
			// The rim draws in a microtask queued while the light's event ran, so before this one.
			await Promise.resolve();
			counts.push(count - before);
		}
		proto.drawArrays = drawArrays;
		return counts;
	}, frames);
	// The window frame and the header redraw for every light.
	expect(draws).toEqual([2, 2, 2]);
});

test("phones keep the header's rim in CSS, without the GPU", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/blog/the-craft-still-lives/");
	await expect(page.locator("html")).toHaveClass(/mobile-ready/);
	await expect(page.locator(".glass-lens")).toHaveCount(0);
	const bar = page.locator(".world-bar");
	// One tint across the bar, so no band ends in a hard line; the rim's light marks the edge.
	await expect(bar).toHaveCSS("background-image", /radial-gradient/);
	await expect(bar).not.toHaveCSS("background-image", /radial-gradient.*radial-gradient/);
	await expect(bar).toHaveCSS("box-shadow", /inset.*inset.*inset/);
});
