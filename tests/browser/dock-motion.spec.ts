import { expect, test } from "@playwright/test";
import { dockGlassSlide } from "../../src/site/desktop/appearance/design-config";

test("the selected glass reverses from its visible position", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/");
	const dock = page.getByRole("navigation", { name: "Dock" });
	await expect(dock.locator('[data-app="about"]')).toHaveAttribute("aria-current", "true");
	const result = await dock.evaluate(async (el) => {
		const about = el.querySelector<HTMLButtonElement>('[data-app="about"]');
		const blog = el.querySelector<HTMLButtonElement>('[data-app="writing"]');
		if (!about || !blog) {
			throw new Error("Expected two dock apps");
		}
		const aboutFace = about.querySelector<HTMLElement>(".action-surface");
		const blogFace = blog.querySelector<HTMLElement>(".action-surface");
		if (!aboutFace || !blogFace) {
			throw new Error("Missing dock glass");
		}
		blog.click();
		await new Promise(requestAnimationFrame);
		const slide = blogFace.getAnimations()[0];
		if (!slide) {
			throw new Error("Glass did not slide");
		}
		slide.pause();
		slide.currentTime = Number(slide.effect?.getTiming().duration) / 2;
		const midway = blogFace.getBoundingClientRect().left;
		about.click();
		// The desktop synchronizes the dock through its task observer.
		await Promise.resolve();
		const reverse = aboutFace.getAnimations()[0];
		if (!reverse) {
			throw new Error("Glass did not reverse");
		}
		reverse.pause();
		reverse.currentTime = 0;
		return {
			duration: slide.effect?.getTiming().duration,
			midway,
			restart: aboutFace.getBoundingClientRect().left,
			start: about.getBoundingClientRect().left,
			end: blog.getBoundingClientRect().left,
		};
	});
	expect(result.duration).toBe(dockGlassSlide.duration);
	expect(result.midway).toBeGreaterThan(Math.min(result.start, result.end));
	expect(result.midway).toBeLessThan(Math.max(result.start, result.end));
	expect(result.restart).toBeCloseTo(result.midway, 1);
});

test("reduced motion switches apps immediately on the lab desktop", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/lab/?motion=catch");
	await expect(page.getByRole("button", { name: "Dock motion" })).toHaveCount(0);
	const dock = page.getByRole("navigation", { name: "Dock" });
	await dock.locator('[data-app="about"]').click();
	await expect(dock.locator('[data-app="about"]')).toHaveAttribute("aria-current", "true");
	await dock.locator('[data-app="writing"]').press("Enter");
	await expect(dock.locator('[data-app="writing"]')).toHaveAttribute("aria-current", "true");
	expect(await dock.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
});
