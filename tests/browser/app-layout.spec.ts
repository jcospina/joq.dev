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
	["/blog/the-craft-still-lives/", ".article-opening"],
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

// The window's inset grows with the pane (24px at 320, 32px at 640, 48px from 1280, never below
// 16px), the same in a desktop window and on the mobile shell.
function expectedInset(paneWidth: number) {
	const line = Math.min(8 + paneWidth * 0.05, 16 + paneWidth * 0.025);
	return Math.min(Math.max(line, 16), 48);
}
const desktopPanes = [266, 300, 320, 480, 640, 800, 960, 1280, 1400];
const mobileViewports = [320, 390, 640, 768, 1024];

function paneInset(content: Locator) {
	return content.evaluate((node) => {
		const style = getComputedStyle(node);
		return {
			inset: Number.parseFloat(style.getPropertyValue("--pane-inset")),
			left: Number.parseFloat(style.paddingLeft),
			right: Number.parseFloat(style.paddingRight),
			top: Number.parseFloat(style.paddingTop),
		};
	});
}

function expectInset(
	measured: Awaited<ReturnType<typeof paneInset>>,
	inset: number,
	where: string,
	sides: ReadonlyArray<keyof typeof measured> = ["inset", "left", "right", "top"],
) {
	for (const side of sides) {
		expect(measured[side], `${where}: ${side}`).toBeCloseTo(inset, 1);
	}
}

for (const [path, contentSelector] of [
	["/about/", ".about-copy"],
	["/experiments/", ".experiments-content"],
	["/blog/", ".writing-content"],
	["/blog/the-craft-still-lives/", ".article-document"],
	["/status/404/", ".status-content"],
	["/wallpaper-studio/", ".atlas-desk"],
] as const) {
	test(`${path} pads its content with the shared pane inset`, async ({ page }) => {
		for (const width of mobileViewports) {
			const inset = expectedInset(width);
			await page.setViewportSize({ width, height: 844 });
			await page.goto(path);
			await expect(page.locator("html")).toHaveClass(/mobile-ready/);
			const mobile = await paneInset(page.locator(".window:visible").locator(contentSelector));
			// The studio's live preview sits above its desk, so the preview takes the top inset there.
			const sides =
				path === "/wallpaper-studio/" ? (["inset", "left", "right"] as const) : undefined;
			expectInset(mobile, inset, `mobile shell, ${width}px viewport`, sides);
			// Phones up to 400px keep the bar's narrower edge so its navigation fits.
			if (width > 400) {
				const bar = await page
					.locator(".world-bar")
					.evaluate((node) => Number.parseFloat(getComputedStyle(node).paddingLeft));
				expect(bar, `mobile bar, ${width}px viewport`).toBeCloseTo(inset, 1);
			}
		}

		// Crossing into the desktop shell reloads the page, so wait for it instead of navigating.
		await page.setViewportSize({ width: 1440, height: 900 });
		await expect(page.locator("html")).toHaveClass(/desktop-ready/);
		const content = page.locator(".window:visible").locator(contentSelector);
		const frame = content.locator("xpath=ancestor::*[@data-window]");
		for (const width of desktopPanes) {
			await frame.evaluate((win: HTMLElement, width) => {
				const pane = win.querySelector<HTMLElement>(".window-content");
				if (!pane) {
					throw new Error("Missing app pane");
				}
				win.style.width = `${width + win.offsetWidth - pane.clientWidth}px`;
			}, width);
			expectInset(
				await paneInset(content),
				expectedInset(width),
				`desktop window, ${width}px pane`,
			);
		}
	});
}

test("the article's opening, contents rail, body and end start on the pane inset", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto("/blog/the-craft-still-lives/");
	await expect(page.locator("html")).toHaveClass(/desktop-ready/);
	const frame = page.locator(".window-article:visible");
	for (const [width, spread] of [
		[800, "compact"],
		[1100, "wide"],
	] as const) {
		await frame.evaluate((win: HTMLElement, width) => {
			const pane = win.querySelector<HTMLElement>(".window-content");
			if (!pane) {
				throw new Error("Missing app pane");
			}
			win.style.width = `${width + win.offsetWidth - pane.clientWidth}px`;
		}, width);
		await expect(frame).toHaveAttribute("data-spread", spread);
		const edges = await frame.evaluate((win) => {
			const pane = win.querySelector(".window-content");
			if (!pane) {
				throw new Error("Missing app pane");
			}
			const paneLeft = pane.getBoundingClientRect().left;
			const textLeft = (selector: string) => {
				const element = win.querySelector(selector);
				if (!element?.checkVisibility()) {
					return null;
				}
				const range = document.createRange();
				range.selectNodeContents(element);
				const box = [...range.getClientRects()].find(({ width }) => width > 0);
				return box ? Math.round(box.left - paneLeft) : null;
			};
			const boxLeft = (selector: string) => {
				const element = win.querySelector(selector);
				return element?.checkVisibility()
					? Math.round(element.getBoundingClientRect().left - paneLeft)
					: null;
			};
			const inset = Number.parseFloat(
				getComputedStyle(win.querySelector(".article-document") ?? win).paddingLeft,
			);
			return {
				inset: Math.round(inset),
				opening: boxLeft(".article-opening"),
				rule: boxLeft(".reader-spread"),
				contents: textLeft(".article-outline > span"),
				body: textLeft(".article-body p"),
				end: boxLeft(".article-end"),
			};
		});
		expect(edges.inset).toBe(Math.round(expectedInset(width)));
		// A cover's edge sits on the inset; its title sits inside the photo.
		expect(edges.opening).toBe(edges.inset);
		expect(edges.rule).toBe(edges.inset);
		expect(edges.end).toBe(edges.inset);
		if (spread === "wide") {
			expect(edges.contents).toBe(edges.inset);
		} else {
			expect(edges.body).toBe(edges.inset);
		}
	}
});
