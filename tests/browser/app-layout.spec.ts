import { expect, type Locator, test } from "@playwright/test";

function innerStyles(content: Locator) {
	return content.evaluate((node) => {
		const style = getComputedStyle(node);
		const heading = node.querySelector("h1");
		return {
			layout: style.getPropertyValue("--app-layout").trim(),
			width: style.width,
			padding: style.padding,
			display: style.display,
			columns: style.gridTemplateColumns,
			headingSize: heading && getComputedStyle(heading).fontSize,
		};
	});
}

for (const [path, contentSelector] of [
	["/about/", ".about-copy"],
	["/experiments/", ".experiments-content"],
	["/blog/", ".writing-content"],
	["/blog/reading-the-moon/", ".article-opening"],
	["/status/404/", ".status-content"],
] as const) {
	test(`${path} has the same inner layout on a phone and in a desktop window`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(path);
		await expect(page.locator("html")).toHaveClass(/mobile-ready/);
		const content = page.locator(".window:visible").locator(contentSelector);
		const mobile = await innerStyles(content);
		expect(mobile.layout).toBe("mobile");
		await page.setViewportSize({ width: 1440, height: 900 });
		await expect(page.locator("html")).toHaveClass(/desktop-ready/);
		const frame = content.locator("xpath=ancestor::*[@data-window]");
		for (const width of [390, 1024, 1025]) {
			await frame.evaluate((win: HTMLElement, width) => {
				const pane = win.querySelector<HTMLElement>(".window-content");
				if (!pane) {
					throw new Error("Missing app pane");
				}
				win.style.width = `${width + win.offsetWidth - pane.clientWidth}px`;
			}, width);
			expect((await innerStyles(content)).layout).toBe(width <= 1024 ? "mobile" : "desktop");
			if (width === 390) {
				expect(await innerStyles(content)).toEqual(mobile);
			}
		}
	});
}
