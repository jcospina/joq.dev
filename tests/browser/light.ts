import { expect, type Page } from "@playwright/test";
import { paletteAt } from "../../src/site/appearance/palette";

/** Turns the visible theme switch to full day or full night and waits for the light to settle. */
export async function setTheme(page: Page, theme: "day" | "night") {
	const toggle = page.locator("[data-theme-switch]:visible").first();
	if ((await toggle.isChecked()) !== (theme === "night")) {
		await toggle.click();
	}
	await expect(page.locator(".world")).toHaveAttribute("data-light-end", theme);
}

/** The light as it stands right now. It never retries, so a swap still animating fails. */
export function lightNow(page: Page) {
	return page
		.locator(".world")
		.evaluate((world: HTMLElement) => ({
			end: world.dataset.lightEnd,
			progress: world.style.getPropertyValue("--light-progress"),
			running: document.getAnimations().filter((a) => a.playState === "running").length,
		}));
}

/** The clip-path keyframes of the theme switch's circle reveal, while one runs. */
export function revealClip(page: Page) {
	return page.evaluate(() =>
		document.getAnimations().flatMap((animation) => {
			const effect = animation.effect as KeyframeEffect;
			return effect.pseudoElement === "::view-transition-new(root)"
				? effect.getKeyframes().map((frame) => frame.clipPath)
				: [];
		}),
	);
}

/**
 * Paints one frame of the theme switch's animation at `value` (0 day, 100 night), as light.ts does:
 * the palette and progress on the desktop root, then the change event the light controller follows.
 */
export async function paintLight(page: Page, value: number) {
	await page.evaluate(
		({ palette, progress }) => {
			const world = document.querySelector<HTMLElement>(".world");
			if (!world) {
				throw new Error("Missing desktop world");
			}
			for (const [key, color] of Object.entries(palette)) {
				world.style.setProperty(`--${key}`, color);
			}
			world.style.setProperty("--light-progress", String(progress));
			world.dispatchEvent(new Event("illuminationchange"));
		},
		{ palette: paletteAt(value), progress: value / 100 },
	);
	await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
}

/** Paints the light whose night boundary passes through `point`, to a tenth of a percent. */
export async function paintBoundaryThrough(page: Page, point: { x: number; y: number }) {
	// Full night covers everything, so the boundary's reach is measured at half light.
	await paintLight(page, 50);
	const percent = await page.evaluate(({ x, y }) => {
		const world = document.querySelector<HTMLElement>(".world");
		if (!world) {
			throw new Error("Missing desktop world");
		}
		const area = world.getBoundingClientRect();
		const offset = Number.parseFloat(world.style.getPropertyValue("--light-origin"));
		const full = 2 * Number.parseFloat(world.style.getPropertyValue("--night-radius"));
		return (
			Math.round((1000 * Math.hypot(x - area.left - offset, y - area.top - offset)) / full) / 10
		);
	}, point);
	await paintLight(page, percent);
}
