import { expect, test } from "@playwright/test";

test("clicking a dock item opens a window named after it", async ({ page }) => {
	await page.goto("/");
	// The Blog app keeps its original window class.
	for (const [id, windowClass] of [
		["about", "window-about"],
		["blog", "window-writing"],
		["experiments", "window-experiments"],
	]) {
		const button = page.locator(`.world-bar .desktop-dock [data-app="${id}"]`);
		const title = (await button.locator(".dock-label").textContent())?.trim();
		if (!title) {
			throw new Error("Dock app needs a visible label");
		}
		await button.click();
		await expect(page.locator(`.${windowClass}`)).toHaveAccessibleName(title);
	}
});

for (const width of [390, 1440]) {
	test(`lab mode follows app navigation at ${width}px and requires an explicit flag`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 });
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/blog/?lab=true");
		const html = page.locator("html");
		await expect(html).toHaveAttribute("data-lab", "");
		await page.getByRole("link", { name: "The Craft Still Lives" }).click();
		const article = "/blog/the-craft-still-lives/";
		await expect(page).toHaveURL(`${article}?lab=true`);
		await page.reload();
		await expect(html).toHaveAttribute("data-lab", "");
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
			"href",
			`https://joq.dev${article}`,
		);
		await page.goBack();
		await expect(page).toHaveURL("/blog/?lab=true");
		await page.goto("/blog/?lab=false");
		await expect(html).not.toHaveAttribute("data-lab");
		await page.goto("/blog/");
		await expect(html).not.toHaveAttribute("data-lab");
	});
}
