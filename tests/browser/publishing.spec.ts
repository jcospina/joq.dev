/// <reference types="node" />
import process from "node:process";
import { expect, type Locator, test } from "@playwright/test";

import { readingSizes } from "../../src/site/reading-sizes";

async function expectReaderScale(article: Locator) {
	const prose = article.locator(".article-document");
	const textSize = () => prose.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
	const normal = await textSize();
	const sizes = new Set<number>();
	for (const _ of readingSizes) {
		await article.locator("[data-text-size]").click();
		sizes.add(await textSize());
	}
	expect(sizes.size).toBe(readingSizes.length);
	expect(Math.min(...sizes)).toBeLessThan(normal);
	expect(Math.max(...sizes)).toBeGreaterThan(normal);
	expect(await textSize()).toBe(normal);
}

test.skip(
	!process.env.PUBLISHING_FIXTURES,
	"Run npm run test:publishing to install temporary fixtures",
);

test.describe("publishing integration", () => {
	test("a discovered application and published article work through the desktop", async ({
		page,
	}) => {
		const errors: string[] = [];
		page.on("pageerror", (error) => errors.push(error.message));
		await page.goto("/blog/");
		await page.getByRole("link", { name: "Publishing integration fixture" }).click();
		const article = page.locator(".window-article");
		await expect(article).toBeVisible();
		await expect(article).toHaveAttribute("data-client-state", "ready");
		await expect(article.locator(".margin-note")).toHaveCount(2);
		await expect(article.locator(".article-body blockquote")).toHaveCount(1);
		// Override the theme to verify each part of the article follows its own font token.
		await article.evaluate((el: HTMLElement) => {
			el.style.setProperty("--font-title", "serif");
			el.style.setProperty("--font-code", "monospace");
			el.style.setProperty("--font-body", "sans-serif");
		});
		await expect(article.locator(".article-body h2").first()).toHaveCSS("font-family", "serif");
		await expect(article.locator(".article-body pre code")).toHaveCSS("font-family", "monospace");
		await expect(article.locator(".article-document")).toHaveCSS("font-family", "sans-serif");
		await expectReaderScale(article);
		const outline = article.locator(".article-outline a");
		await outline.last().click();
		await expect(page).toHaveURL(/#a-repeated-heading-1$/);
		await page.reload();
		await expect(page.locator(".article-body h2").last()).toBeInViewport();
		const appButton = page.locator('[data-app="publishing-test-app"]');
		await expect(appButton.locator(".app-glyph")).toHaveCSS("mask-image", /camera-duotone/);
		await appButton.click();
		await expect(
			page.locator("[data-window]:has([data-count]) [data-drag] > .app-glyph"),
		).toHaveCSS("mask-image", /camera-duotone/);
		const appWindow = page.locator("[data-app-content]:not([inert]):has([data-count])");
		const counter = appWindow.locator("[data-count]");
		await appWindow.getByRole("button", { name: "Increment" }).click();
		await expect(counter).toHaveText("1");
		await appWindow.locator("[data-close]").click();
		await expect(appWindow).toHaveCount(0);
		await appButton.click();
		await expect(counter).toHaveText("0");
		expect(errors).toEqual([]);
	});
	test("article content, notes and anchors work without JavaScript", async ({ browser }) => {
		const context = await browser.newContext({
			javaScriptEnabled: false,
			viewport: { width: 390, height: 844 },
		});
		const page = await context.newPage();
		await page.goto("http://127.0.0.1:14323/blog/publishing-test-article/");
		await expect(page.locator("h1")).toHaveText("Publishing integration fixture");
		await expect(page.locator(".margin-note strong")).toHaveText("rich margin note");
		await page.locator(".article-outline a").last().click();
		await expect(page.locator(".article-body h2").last()).toBeInViewport();
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true,
		);
		await page.screenshot({ path: "test-results/article-mobile.png", fullPage: true });
		await context.close();
	});
});

test("inline emphasis keeps a word space at every light level", async ({ page }) => {
	await page.goto("/blog/publishing-test-article/");
	const caption = page.locator(".article-body p").filter({ hasText: "The caption reads" });
	for (const width of [390, 1280]) {
		await page.setViewportSize({ width, height: 840 });
		for (const level of ["0", "50", "100"]) {
			await page.locator("#daylight").fill(level);
			const space = await caption.evaluate((p) => {
				const bold = p.querySelector("strong");
				const italic = p.querySelector("em");
				if (!bold || !italic) {
					throw new Error("Missing emphasis");
				}
				return italic.getBoundingClientRect().left - bold.getBoundingClientRect().right;
			});
			expect(space).toBeGreaterThan(2);
		}
	}
});
