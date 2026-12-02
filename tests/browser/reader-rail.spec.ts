import { expect, test } from "@playwright/test";

test("the rail opens on the untitled lead-in and keeps whole dots and focus rings", async ({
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
	const geometry = await nav.evaluate((outline) => {
		const opening = outline.querySelector(".outline-lead");
		const first = outline.querySelector("a");
		if (!opening || !first) {
			throw new Error("Expected the lead-in and a section");
		}
		const line = getComputedStyle(opening, "::after");
		const dot = getComputedStyle(first, "::before");
		const box = outline.getBoundingClientRect();
		const link = first.getBoundingClientRect();
		const lineEnd =
			opening.getBoundingClientRect().top + parseFloat(line.top) + parseFloat(line.height);
		return {
			lineToDot: Math.abs(lineEnd - (link.top + parseFloat(dot.top))),
			dotRoom: link.left - parseFloat(dot.width) / 2 - box.left,
			ringRoom: Math.min(link.left - box.left, box.right - link.right),
		};
	});
	expect(geometry.lineToDot).toBeLessThan(1);
	expect(geometry.dotRoom).toBeGreaterThanOrEqual(4);
	expect(geometry.ringRoom).toBeGreaterThanOrEqual(7);
	await sample
		.locator(".article-body h2")
		.first()
		.evaluate((el) => el.scrollIntoView());
	await expect(lead).toHaveAttribute("data-passed", "");
	await expect(nav.locator("a").first()).toHaveAttribute("aria-current", "location");
});

test("before the reader script mounts, the wide rail already sits beside the article", async ({
	page,
}) => {
	await page.route(/\.js(\?|$)/, async (route) => {
		const response = await route.fetch();
		const body = await response.text();
		// Hold the reader's own chunk so the window stays in its loading state.
		if (!body.includes("reader-position")) {
			await route.fulfill({ response, body });
		}
	});
	await page.goto("/blog/the-craft-still-lives/");
	const sample = page.locator(".window-article");
	await expect(sample).toHaveAttribute("data-client-state", "loading");
	const nav = sample.locator(".article-outline");
	await expect(nav).toHaveCSS("position", "sticky");
	const [rail, body] = await Promise.all([
		nav.boundingBox(),
		sample.locator(".article-body").boundingBox(),
	]);
	expect(rail && body && rail.x + rail.width).toBeLessThan(body?.x ?? 0);
});
