import { expect, test } from "@playwright/test";

test("reduced motion switches apps immediately on the lab desktop", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/?lab=true");
	const dock = page.getByRole("navigation", { name: "Dock" });
	await dock.locator('[data-app="about"]').click();
	await expect(dock.locator('[data-app="about"]')).toHaveAttribute("aria-current", "true");
	await dock.locator('[data-app="blog"]').press("Enter");
	await expect(dock.locator('[data-app="blog"]')).toHaveAttribute("aria-current", "true");
	expect(await dock.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
});

test("the labeled desktop dock and the reader’s tone selector answer the keyboard", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	const dock = page.getByRole("navigation", { name: "Dock" });
	const about = dock.locator('[data-app="about"]');
	const blog = dock.locator('[data-app="blog"]');
	await expect(dock.locator("[data-choice-label]:visible")).toHaveCount(
		await dock.getByRole("button").count(),
	);
	await about.focus();
	await about.press("ArrowRight");
	await expect(blog).toBeFocused();
	await blog.press("Enter");
	await expect(blog).toHaveAttribute("aria-current", "true");
	await page.getByRole("link", { name: "The Craft Still Lives" }).click();
	const paper = page.getByRole("button", { name: "Paper tone" });
	await paper.press("End");
	const night = page.getByRole("button", { name: "Night tone" });
	await expect(night).toBeFocused();
	await night.press("Space");
	await expect(night).toHaveAttribute("aria-pressed", "true");
	await expect(page.locator(".window-article.active")).toHaveAttribute("data-tone", "night");
	expect(await night.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
});

test("the dock keeps app labels visible and names the open article", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/blog/the-craft-still-lives/");
	const dock = page.getByRole("navigation", { name: "Dock" });
	const blog = dock.locator('[data-app="blog"]');
	await expect(blog).toHaveAttribute("aria-current", "true");
	await expect(dock.locator("[data-choice-label]:visible")).toHaveText([
		"About me",
		"Blog",
		"Experiments",
	]);
	await page.keyboard.press("F6");
	await expect(blog).toHaveAttribute("aria-current", "true");
	await expect(blog).toHaveAccessibleDescription(/The Craft Still Lives/);
});
