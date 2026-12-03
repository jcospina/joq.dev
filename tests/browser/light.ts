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
			running: document.getAnimations().filter((a) => a.playState === "running").length,
		}));
}

/** Whether the theme switch's reveal of the new light is on screen. */
export function revealing(page: Page) {
	return page.evaluate(() =>
		document
			.getAnimations()
			.some(
				(animation) =>
					animation.playState === "running" &&
					(animation.effect as KeyframeEffect).pseudoElement?.startsWith("::view-transition"),
			),
	);
}
