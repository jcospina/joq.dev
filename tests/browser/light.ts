import { expect, type Page } from "@playwright/test";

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
