import { expect, test } from "@playwright/test";

test("the rail opens on the untitled lead-in and follows the section being read", async ({
	page,
}) => {
	await page.goto("/blog/the-craft-still-lives/");
	const sample = page.locator(".window-article:not([inert])");
	const nav = sample.locator(".article-outline");
	const lead = nav.locator(".outline-lead");
	await expect(nav.locator(".waypoint-clock")).toHaveText(/left to read/);
	await expect(nav.locator("a[aria-current]")).toHaveCount(0);
	const leadRead = () => lead.evaluate((el) => parseFloat(el.style.getPropertyValue("--read")));
	expect(await leadRead()).toBe(0);
	await sample.locator(".article-scroll").evaluate((el) => el.scrollBy(0, 240));
	await expect.poll(leadRead).toBeGreaterThan(0);
	await sample
		.locator(".article-body h2")
		.first()
		.evaluate((el) => el.scrollIntoView());
	await expect(lead).toHaveAttribute("data-passed", "");
	await expect(nav.locator("a").first()).toHaveAttribute("aria-current", "location");
});
