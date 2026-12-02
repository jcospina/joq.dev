/// <reference types="node" />
import process from "node:process";
import { expect, type Locator, test } from "@playwright/test";

import { lightKey } from "../../src/site/preferences";
import { readingSizes } from "../../src/site/reading-sizes";

async function expectFootnoteNavigation(article: Locator) {
	const ref = article.locator("[data-footnote-ref]").first();
	await ref.click();
	const note = article.locator(".footnotes li").first();
	await expect(note).toBeFocused();
	await note.locator("[data-footnote-backref]").click();
	await expect(ref).toBeFocused();
	expect(await ref.evaluate((el: HTMLElement) => el.tabIndex)).toBe(0);
}

async function expectReaderScale(article: Locator) {
	const prose = article.locator(".article-document");
	const textSize = () => prose.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
	const normal = await textSize();
	const sizes = new Set<number>();
	const page = article.page();
	const settings = page.getByRole("button", { name: "Reading settings" });
	if (await settings.isVisible()) {
		await settings.click();
	}
	for (const size of readingSizes) {
		await page.getByRole("radio", { name: size.label, exact: true }).check();
		sizes.add(await textSize());
	}
	expect(sizes.size).toBe(readingSizes.length);
	expect(Math.min(...sizes)).toBeLessThan(normal);
	expect(Math.max(...sizes)).toBeGreaterThan(normal);
	await page.getByRole("radio", { name: "Default" }).check();
	await article.page().keyboard.press("Escape");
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
		await expect(article.locator(".footnotes li")).toHaveCount(2);
		await expect(article.locator(".article-body blockquote")).toHaveCount(1);
		// Override the theme to verify each part of the article follows its own font token.
		await article.evaluate((el: HTMLElement) => {
			el.style.setProperty("--font-title", "serif");
			el.style.setProperty("--font-code", "monospace");
			el.style.setProperty("--font-body", "sans-serif");
		});
		await expect(article.locator(".article-opening h1")).toHaveCSS("font-family", "serif");
		await expect(article.locator(".article-body h2").first()).toHaveCSS("font-family", "serif");
		await expect(article.locator(".article-body pre code")).toHaveCSS("font-family", "monospace");
		await expect(article.locator(".article-document")).toHaveCSS("font-family", "sans-serif");
		await expectFootnoteNavigation(article);
		await expectReaderScale(article);
		const outline = article.locator('.article-outline a[href$="#a-repeated-heading-1"]');
		await outline.last().click();
		await expect(page).toHaveURL(/#a-repeated-heading-1$/);
		await page.reload();
		await expect(page.locator('.article-body h2[id$="a-repeated-heading-1"]')).toBeInViewport();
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
		await expect(page.locator(".footnotes li strong")).toHaveText("rich footnote");
		await page.locator("[data-footnote-ref]").first().click();
		await expect(page.locator(".footnotes li:target")).toBeInViewport();
		await page.locator(".footnotes li:target [data-footnote-backref]").click();
		await expect(page.locator("[data-footnote-ref]").first()).toBeFocused();
		await page.locator(".article-outline a").last().click();
		await expect(page.locator(".article-body h2").last()).toBeInViewport();
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true,
		);
		await page.screenshot({ path: "test-results/article-mobile.png", fullPage: true });
		await context.close();
	});
});

test("a folder-discovered app opens from the phone menu and mounts its controller", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/");
	const nav = page.getByRole("navigation", { name: "Primary navigation" });
	// Phones keep About me and Blog in the bar; other launchers join the menu.
	await page.getByRole("button", { name: "Menu" }).click();
	const more = page.getByRole("navigation", { name: "More pages" });
	await more.getByRole("link", { name: /Discovered app/ }).click();
	await expect(page.locator('#mobile-menu a[href="/publishing-test-app/"]')).toHaveAttribute(
		"aria-current",
		"page",
	);
	const app = page.locator("[data-window]");
	await expect(app).toHaveCount(1);
	await app.getByRole("button", { name: "Increment" }).click();
	await expect(app.locator("[data-count]")).toHaveText("1");
	await page.goBack();
	await expect(nav.getByRole("link", { name: "About me" })).toHaveAttribute("aria-current", "page");
});

for (const width of [390, 1440]) {
	test(`an experiment publishes from a sibling module at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 900 });
		await page.goto("/experiments/");
		const index = page.getByRole("navigation", { name: "Published experiments" });
		await expect(index.getByRole("link", { name: /Discovered app/ })).toHaveCount(0);
		await expect(index.getByRole("link", { name: /Wallpaper Studio/ })).toBeVisible();
		await expect(page.locator('.desktop-dock [data-app="publishing-test-experiment"]')).toHaveCount(
			0,
		);
		await expect(page.locator('.mobile-nav a[href="/publishing-test-experiment/"]')).toHaveCount(0);
		const counter = index.getByRole("link", { name: /Counter experiment/ });
		await expect(counter).toHaveAttribute("href", "/publishing-test-experiment/");
		await counter.click();
		await expect(page).toHaveURL("/publishing-test-experiment/");
		await page.getByRole("button", { name: "Increment" }).click();
		await expect(page.locator("[data-count]")).toHaveText("1");
		if (width === 390) {
			await expect(page.locator('.mobile-nav a[href="/experiments/"]')).toHaveAttribute(
				"aria-current",
				"location",
			);
		}
	});
}

test("mobile articles scroll as pages and return to the blog", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 710 });
	await page.goto("/blog/");
	await page.getByRole("link", { name: "Publishing integration fixture" }).click();
	const article = page.locator(".window-article");
	await expect(article).toHaveAttribute("data-client-state", "ready");
	await expectReaderScale(article);
	await article.getByRole("button", { name: "Contents" }).click();
	await article.locator(".article-outline a").last().click();
	await expect(article.locator(".article-body h2").last()).toBeInViewport();
	expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
	await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeInViewport();
	await page.getByRole("link", { name: "Back to blog" }).click();
	await expect(page).toHaveURL("/blog/");
});

for (const width of [390, 1280]) {
	test(`inline emphasis keeps a word space at every light level at ${width}px`, async ({
		page,
	}) => {
		const caption = page.locator(".article-body p").filter({ hasText: "The caption reads" });
		await page.setViewportSize({ width, height: 840 });
		await page.goto("/blog/publishing-test-article/");
		for (const level of ["0", "50", "100"]) {
			await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
				lightKey,
				level,
			] as const);
			await page.reload();
			await expect(page.locator(".world")).toHaveCSS(
				"--light-progress",
				String(Number(level) / 100),
			);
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
	});
}
