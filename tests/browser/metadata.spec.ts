import { expect, type Page, test } from "@playwright/test";

const schema = (page: Page) => page.locator("[data-page-schema]").textContent();
const served = (html: string) =>
	html.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)?.[1];

// Rendering crawlers (Googlebot, Bingbot) read the head after scripts run; the shell once replaced it.
test("the head a crawler renders matches the one the server sent", async ({ page }) => {
	const listing = await (await page.request.get("/blog/")).text();
	const article = listing.match(/href="(\/blog\/[^"/]+\/)"/)?.[1];
	for (const path of ["/", article ?? "/blog/"]) {
		const response = await page.goto(path);
		const html = (await response?.text()) ?? "";
		await page.waitForLoadState("networkidle");
		expect(await schema(page)).toBe(served(html));
		const image = html.match(/property="og:image" content="([^"]+)"/)?.[1];
		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", image ?? "");
	}
});

test("browsing moves the canonical URL along and drops the previous page's preview", async ({
	page,
}) => {
	await page.goto("/");
	const dock = page.getByRole("navigation", { name: "Dock" });
	await dock.getByRole("button", { name: /Blog/ }).click();
	await expect(page).toHaveURL("/blog/");
	await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/blog\/$/);
	await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
	expect(JSON.parse((await schema(page)) ?? "").url).toMatch(/\/blog\/$/);
	// About repeats the home page, so it keeps pointing search engines at the home URL.
	await dock.getByRole("button", { name: /About me/ }).click();
	await expect(page).toHaveURL("/about/");
	await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://joq.dev/");
});
