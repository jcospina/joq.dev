import { expect, type Locator, type Page, test } from "@playwright/test";
import { setTheme } from "./light";

// Headless Chromium hides scrollbars by default. Without that flag it draws classic bars that take
// space, like macOS with a mouse attached, Windows and Linux: the case the site styles to auto-hide.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

const clear = "rgba(0, 0, 0, 0) rgba(0, 0, 0, 0)";
const shown = "data-scrollbar-shown";

/** The middle of the vertical bar, from the scroller's own client box. */
async function barPoint(scroller: Locator) {
	return scroller.evaluate((el: HTMLElement) => {
		const rect = el.getBoundingClientRect();
		const gutter = el.offsetWidth - el.clientWidth - el.clientLeft;
		return {
			gutter,
			x: rect.left + el.clientLeft + el.clientWidth + gutter / 2,
			y: rect.top + rect.height / 2,
		};
	});
}

async function rests(page: Page, scroller: Locator) {
	await expect(page.locator("html")).toHaveAttribute("data-scrollbars", "auto");
	await expect(scroller).not.toHaveAttribute(shown);
	await expect(scroller).toHaveCSS("scrollbar-color", clear);
}

test("a window's classic scrollbar rests clear and shows while scrolling or hovered", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/about/");
	await expect(page.locator("html")).toHaveClass(/desktop-ready/);
	const pane = page.locator(".window-about .window-content");
	expect(await pane.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
	const bar = await barPoint(pane);
	// The gutter stays reserved, so showing and hiding never shifts the text.
	expect(bar.gutter).toBeGreaterThan(0);
	await page.mouse.move(bar.x - 200, bar.y);
	await rests(page, pane);

	await page.mouse.wheel(0, 240);
	await expect(pane).toHaveAttribute(shown);
	const day = await pane.evaluate((el) => getComputedStyle(el).scrollbarColor);
	expect(day).not.toBe(clear);
	expect(day).toMatch(/rgba\(0, 0, 0, 0\)$/);
	await rests(page, pane);

	await page.mouse.move(bar.x, bar.y);
	await expect(pane).toHaveAttribute(shown);
	await page.mouse.down();
	await page.mouse.move(bar.x - 200, bar.y);
	await page.waitForTimeout(1200);
	// A held drag keeps the bar until the button is released.
	await expect(pane).toHaveAttribute(shown);
	await page.mouse.up();
	await page.mouse.move(bar.x - 201, bar.y);
	await rests(page, pane);

	await setTheme(page, "night");
	await expect(pane).toHaveCSS("color-scheme", "dark");
	await page.mouse.move(bar.x, bar.y);
	await expect(pane).toHaveAttribute(shown);
	await expect(pane).not.toHaveCSS("scrollbar-color", day);
	await expect(pane).toHaveCSS("scrollbar-color", /rgba\(0, 0, 0, 0\)$/);
});

test("nested scrollers keep resting while the reader's bar shows", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/blog/the-craft-still-lives/");
	await expect(page.locator("html")).toHaveClass(/desktop-ready/);
	const scroll = page.locator(".window-article:not([inert]) .article-scroll");
	await rests(page, scroll);
	const box = await scroll.boundingBox();
	if (!box) {
		throw new Error("Reader scroller is not visible");
	}
	await page.mouse.move(box.x + box.width / 2, box.y + 200);
	await page.mouse.wheel(0, 400);
	await expect(scroll).toHaveAttribute(shown);
	await expect(scroll.locator("pre").first()).toHaveCSS("scrollbar-color", clear);
});

test("the mobile shell's document bar shows on scroll and on hover", async ({ page }) => {
	await page.setViewportSize({ width: 800, height: 700 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/about/");
	const html = page.locator("html");
	await expect(html).toHaveClass(/mobile-ready/);
	await rests(page, html);
	await page.mouse.move(400, 300);
	await page.mouse.wheel(0, 300);
	await expect(html).toHaveAttribute(shown);
	await rests(page, html);
	const edge = await html.evaluate((el) => el.clientWidth + (innerWidth - el.clientWidth) / 2);
	await page.mouse.move(edge, 300);
	await expect(html).toHaveAttribute(shown);
	await page.mouse.move(400, 300);
	await rests(page, html);
});

test("an idle bar fades out in its own ink", async ({ page }) => {
	await page.goto("/about/");
	await expect(page.locator("html")).toHaveClass(/desktop-ready/);
	const pane = page.locator(".window-about .window-content");
	const bar = await barPoint(pane);
	await page.mouse.move(bar.x - 200, bar.y);
	await page.mouse.wheel(0, 240);
	await expect(pane).toHaveAttribute(shown);
	const fading = await pane.evaluate(async (el) => {
		while (el.hasAttribute("data-scrollbar-shown")) {
			await new Promise(requestAnimationFrame);
		}
		await new Promise((resolve) => setTimeout(resolve, 60));
		return getComputedStyle(el).scrollbarColor;
	});
	// Partway out, in the ink's hue rather than through black.
	expect(fading).toMatch(/^rgba\((?!0, 0, 0,)\d+, \d+, \d+, 0\.\d+\) rgba\(0, 0, 0, 0\)$/);
	await expect(pane).toHaveCSS("scrollbar-color", clear);
});
