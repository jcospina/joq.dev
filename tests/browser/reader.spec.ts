import { expect, type Page, test } from "@playwright/test";
import { setTheme } from "./light";

const articlePath = "/blog/the-craft-still-lives/";
const reader = (page: Page) => page.locator(".window-article:not([inert])");
test("the cover ships with the site title face and its byline inside the article", async ({
	browser,
}) => {
	const page = await browser.newPage({ javaScriptEnabled: false });
	await page.goto(articlePath);
	const sample = reader(page);
	await expect(sample.locator(".opening-copy h1")).toHaveCSS("font-family", /Sora/);
	await expect(sample.locator(".article-opening [data-byline]")).toContainText(
		/Juan Camilo Ospina.*min read/s,
	);
	await expect(sample.locator(".window-content > :first-child")).toHaveClass("article-scroll");
	await page.close();
});

test("Shared heading centers the reader controls and tracks Waypoints progress", async ({
	page,
}) => {
	await page.goto(articlePath);
	const sample = reader(page);
	await sample
		.locator(".article-body h2")
		.nth(2)
		.evaluate((el) => el.scrollIntoView());
	const current = sample.locator(".article-outline a[aria-current]");
	await expect(current).toHaveText("Put a number on it");
	await expect(current).toHaveAttribute("aria-description", /\d+% read/);
	await expect(sample.locator(".article-outline a").first()).toHaveAttribute(
		"aria-description",
		"100% read",
	);
	await expect(sample.locator(".article-outline a").last()).toHaveAttribute(
		"aria-description",
		"0% read",
	);
	const slot = page.locator("[data-app-slot]");
	await expect(slot.locator("[data-quick-tone]:visible")).toHaveCount(4);
	const offset = await slot.evaluate((el) =>
		Math.abs(el.getBoundingClientRect().left + el.clientWidth / 2 - innerWidth / 2),
	);
	expect(offset).toBeLessThan(2);
	await expect(sample.locator(".waypoint-clock")).toHaveText(/(sec|min) left/);
	await expect(page.locator("[data-app-slot] .direct-tools:visible")).toHaveCount(1);
	const scroll = sample.locator(".article-scroll");
	await scroll.evaluate((el) => {
		el.scrollTop = el.scrollHeight;
	});
	await expect(current).toHaveAttribute("aria-description", "100% read");
	await scroll.evaluate((el) => {
		el.scrollTop = 0;
	});
	await expect(sample.locator(".article-outline a").first()).toHaveAttribute(
		"aria-description",
		"0% read",
	);
});

test("each contents segment fills from its dot to the next heading", async ({ page }) => {
	await page.goto(articlePath);
	const sample = reader(page);
	const links = sample.locator(".article-outline a");
	const scroll = sample.locator(".article-scroll");
	await expect(links.first()).toHaveAttribute("aria-description", "0% read");
	const endpoints = await links.evaluateAll(([first, second]) => {
		if (!first || !second) {
			throw new Error("Expected two outline sections");
		}
		const dotCenter = (link: Element) =>
			link.getBoundingClientRect().top + parseFloat(getComputedStyle(link, "::before").top);
		const line = getComputedStyle(first, "::after");
		const start = first.getBoundingClientRect().top + parseFloat(line.top);
		return [
			Math.abs(start - dotCenter(first)),
			Math.abs(start + parseFloat(line.height) - dotCenter(second)),
		];
	});
	expect(Math.max(...endpoints)).toBeLessThan(1);
	await expect(sample.locator(".article-body h2").first()).toHaveCSS("scroll-margin-top", "80px");
	const positions = await scroll.evaluate((el) => {
		const [first, second] = el.querySelectorAll(".article-body h2");
		if (!first || !second) {
			throw new Error("Expected two article sections");
		}
		const edge =
			el.getBoundingClientRect().top + parseFloat(getComputedStyle(first).scrollMarginTop);
		const start = first.getBoundingClientRect().top - edge + el.scrollTop;
		const end = second.getBoundingClientRect().top - edge + el.scrollTop;
		return { midpoint: (start + end) / 2, end };
	});
	for (const y of [positions.midpoint, positions.end, positions.midpoint]) {
		await scroll.evaluate((el, y) => {
			el.scrollTop = y;
		}, y);
		const next = y === positions.end;
		await expect(links.nth(next ? 1 : 0)).toHaveAttribute("aria-current", "location");
		await expect(links.first()).toHaveAttribute(
			"aria-description",
			next ? "100% read" : /^(49|50)% read$/,
		);
		await expect(links.nth(1)).toHaveAttribute("aria-description", "0% read");
	}
});

test("opening and closing a published article brings the reader back to the Blog window", async ({
	page,
}) => {
	await page.goto("/");
	await page.locator('.desktop-dock [data-open="/blog/"]').click();
	const listing = page.getByRole("link", { name: "The Craft Still Lives" });
	await expect(listing.locator("img")).toBeVisible();
	await listing.click();
	await expect(page).toHaveURL(articlePath);
	await expect(reader(page).getByRole("heading", { level: 1 })).toHaveText("The Craft Still Lives");
	await reader(page).locator(".window-actions [data-close]").click();
	await expect(page).toHaveURL("/blog/");
	await expect(listing).toBeVisible();
});

test("the focused app owns the single topbar across focus and maximize", async ({ page }) => {
	await page.goto(articlePath);
	const sample = reader(page);
	const bar = page.locator(".world-bar");
	await expect(bar.locator("[data-app-slot]")).toHaveAccessibleName(
		"The Craft Still Lives controls",
	);
	await bar.getByRole("button", { name: "Sage tone" }).click();
	await expect(sample).toHaveAttribute("data-tone", "sage");
	await sample.locator("[data-maximize]").click();
	await expect(sample.locator("[data-drag]")).toBeHidden();
	await expect(bar.locator("[data-maximize],[data-close]")).toHaveCount(0);
	const restore = sample.locator(".window-actions [data-maximize]");
	await expect(restore).toHaveAccessibleName(/Restore/);
	await expect(restore).toBeVisible();
	await page.locator('.desktop-dock [data-open="/blog/"]').click();
	await expect(bar.getByRole("button", { name: "Focus Blog" })).toHaveAttribute(
		"aria-current",
		"true",
	);
	await expect(bar.locator(".page-commands")).toHaveCount(0);
	await expect(bar.locator("[data-app-slot]")).toBeEmpty();
	await page.getByRole("link", { name: "The Craft Still Lives" }).click();
	await expect(bar.locator(".page-commands")).toHaveCount(1);
	await expect(sample).toHaveAttribute("data-tone", "sage");
	await restore.click();
	await expect(sample.locator("[data-drag]")).toBeVisible();
});

test("maximized reader controls stay pinned to the frame while the article scrolls", async ({
	page,
}) => {
	await page.goto(articlePath);
	const sample = reader(page);
	await sample.locator("[data-maximize]").click();
	await expect
		.poll(() => sample.boundingBox())
		.toMatchObject({ x: 0, y: 0, width: 1440, height: 900 });
	const tab = sample.locator(":scope > .window-actions");
	const controls = await tab.boundingBox();
	if (!controls) {
		throw new Error("Missing reader frame tab");
	}
	expect(controls.x).toBe(0);
	expect(controls.y).toBe(
		await page.locator(".world-bar").evaluate((bar) => bar.getBoundingClientRect().bottom + 4),
	);
	await expect(tab).toHaveCSS("padding", "4px 8px 4px 4px");
	const outline = sample.locator(".article-outline");
	expect((await outline.locator(":scope > span").boundingBox())?.x).toBe(
		(await outline.boundingBox())?.x,
	);
	const hero = await sample.locator(".article-opening").boundingBox();
	const spread = await sample.locator(".reader-spread").boundingBox();
	// The 82rem document keeps the pane inset, 48px on a 1440px pane, on both sides of its content.
	expect(hero?.width).toBe(82 * 16 - 2 * 48);
	expect(hero?.x).toBe(spread?.x);
	expect(hero?.width).toBe(spread?.width);
	const columns = await sample
		.locator(".reader-spread")
		.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").map(parseFloat));
	const [left, center, right] = columns;
	// The side columns share one definition; they differ only by sub-pixel rounding.
	expect(left).toBeCloseTo(right ?? Number.NaN, 1);
	expect(center).toBeGreaterThan(columns.reduce((total, width) => total + width, 0) * 0.69);
	await page.setViewportSize({ width: 1025, height: 800 });
	const scroll = sample.locator(".article-scroll");
	await scroll.evaluate((el) => {
		el.scrollTop = 1200;
	});
	await expect.poll(() => tab.boundingBox()).toEqual(controls);
	expect((await outline.boundingBox())?.y).toBeGreaterThan(controls.y + controls.height);
	await tab.locator("[data-maximize]").click();
	await expect(sample.locator("[data-drag] [data-maximize]")).toBeVisible();
	await expect(sample.locator("[data-drag]")).toHaveCSS("position", "relative");
});

test("changing viewport moves the same size controls, with the scrollbar at the outer edge", async ({
	page,
}) => {
	await page.goto(articlePath);
	const sample = reader(page);
	await page.getByRole("button", { name: "Sepia tone" }).click();
	await page.getByRole("radio", { name: "Large", exact: true }).check();
	await expect(page.locator(".page-key")).toBeHidden();
	await sample.locator("[data-maximize]").click();
	await expect
		.poll(() =>
			sample
				.locator(".article-scroll")
				.evaluate((el) => Math.abs(el.getBoundingClientRect().right - innerWidth)),
		)
		.toBeLessThan(1);
	await page.setViewportSize({ width: 1050, height: 820 });
	await page.getByRole("button", { name: "Reading settings" }).click();
	const sheet = sample.locator(".page-sheet");
	await expect(sheet.locator("[data-quick-tone],select")).toHaveCount(0);
	await expect(sheet.getByRole("radio", { name: "Large", exact: true })).toBeChecked();
	await expect(page.getByRole("button", { name: "Narrow lines", includeHidden: true })).toHaveCount(
		0,
	);
	await page.setViewportSize({ width: 1440, height: 900 });
	await expect(sheet).toBeHidden();
	await expect(sample).toHaveAttribute("data-tone", "sepia");
	await page.locator('.desktop-dock [data-open="/blog/"]').click();
	const blog = page.locator(".window-writing.active");
	await blog.locator("[data-maximize]").click();
	await blog.locator(".window-actions [data-close]").click();
	await expect(sample).toHaveClass(/active/);
});

test("phone palette pairs swatches with labels and retains settings on Back", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(articlePath);
	await expect(page.locator("html")).toHaveClass(/mobile-ready/);
	const sample = reader(page);
	await expect(sample.locator("[data-drag]")).toBeHidden();
	await expect(sample.locator(".article-scroll")).toHaveCSS("overflow-y", "visible");
	await expect(page.locator(".world-bar .page-commands")).toHaveCount(0);
	await sample.getByRole("button", { name: "Reading settings" }).click();
	await sample.getByRole("button", { name: "Sage tone" }).click();
	await page.keyboard.press("Escape");
	await page.getByRole("button", { name: "Reading settings" }).click();
	const sheet = sample.locator(".page-sheet");
	await expect(sheet.getByRole("radio")).toHaveCount(4);
	const tones = sheet.locator("[data-quick-tone]:visible");
	await expect(tones).toHaveCount(4);
	const rows = await tones.evaluateAll((buttons) =>
		buttons.map((button) => {
			const swatch = button.querySelector("i")?.getBoundingClientRect();
			const name = button.querySelector("span")?.getBoundingClientRect();
			return {
				row: Math.round(button.getBoundingClientRect().top),
				inline:
					swatch &&
					name &&
					name.left >= swatch.right &&
					Math.abs(name.top + name.height / 2 - swatch.top - swatch.height / 2) < 2,
			};
		}),
	);
	expect(rows.every((chip) => chip.inline && chip.row === rows[0]?.row)).toBe(true);
	await expect(sample.locator(".reader-corner .page-key")).toBeInViewport();
	await expect(page.locator(".world-bar .page-key")).toHaveCount(0);
	const selected = sheet.locator(".size-choice:has(:checked)");
	expect(
		await selected.locator("[data-choice-face]").evaluate((el) => getComputedStyle(el).boxShadow),
	).toBe(
		await sheet
			.locator("[data-quick-tone][aria-pressed=true] [data-choice-face]")
			.evaluate((el) => getComputedStyle(el).boxShadow),
	);
	await page.keyboard.press("Escape");
	await page.getByRole("button", { name: "Reading settings" }).click();
	await sample.getByRole("radio", { name: "Large", exact: true }).check();
	await page.keyboard.press("Escape");
	await page.evaluate(() => window.scrollTo(0, 750));
	// Tap the visible sticky link without Playwright scrolling its layout box first.
	const blog = await page.locator('.mobile-nav a[href="/blog/"]').boundingBox();
	if (!blog) {
		throw new Error("Mobile Blog link is missing");
	}
	await page.mouse.click(blog.x + blog.width / 2, blog.y + blog.height / 2);
	await expect(page.locator(".window-writing")).toBeVisible();
	await page.goBack();
	await expect(sample).toHaveAttribute("data-tone", "sage");
	await expect(sample.locator(".article-document")).toHaveAttribute("data-typography", "xl");
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(700);
});

test("the production reader honors reduced transparency", async ({ page }) => {
	const media = await page.context().newCDPSession(page);
	await media.send("Emulation.setEmulatedMedia", {
		features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
	});
	await page.goto(articlePath);
	const pane = page.locator(".window-article .window-content");
	await expect(pane).toHaveCSS("backdrop-filter", "blur(0px) saturate(1.5)");
});

test("the contents rail tracks clicks and scrolling in both themes", async ({ page }) => {
	await page.goto(articlePath);
	const sample = reader(page);
	await expect(sample).toHaveAttribute("data-spread", "wide");
	const nav = sample.locator(".article-outline");
	const links = nav.getByRole("link");
	const headings = sample.locator(".article-body h2");
	const active = nav.locator('[aria-current="location"]');
	await expect(active).toHaveCount(0);
	await links.nth(2).click();
	await expect(headings.nth(2)).toBeFocused();
	await expect(active).toHaveText("Put a number on it");
	await headings.nth(1).evaluate((el) => el.scrollIntoView({ block: "start" }));
	await expect(active).toHaveText("Borrow a familiar shape");
	await expect(nav).toBeInViewport();
	await setTheme(page, "night");
	await expect(active).toBeVisible();
	// On a cover the corner holds Contents just before Aa, a pair of icon buttons 8px apart.
	const contents = sample.locator(".reader-corner [data-contents]");
	for (const width of [1024, 769, 768, 390, 320]) {
		await page.setViewportSize({ width, height: 820 });
		await expect(contents).toBeVisible();
		const settings = sample.getByRole("button", { name: "Reading settings" });
		const left = (el: Element) => el.getBoundingClientRect().left;
		const right = (el: Element) => el.getBoundingClientRect().right;
		await expect
			.poll(async () => (await settings.evaluate(left)) - (await contents.evaluate(right)))
			.toBe(8);
	}
	await sample.getByRole("button", { name: "Contents" }).click();
	await expect(links.last()).toBeVisible();
	await expect(nav).toHaveCSS("background-image", /radial-gradient/);
	await expect(nav).toHaveCSS("color-scheme", "dark");
	await links.last().click();
	await expect(headings.last()).toBeFocused();
	await expect(nav).toBeHidden();
});

test("native scrollbar keeps the glass track clear when the reader goes dark", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto(articlePath);
	await expect(page.locator("html")).toHaveClass(/desktop-ready/);
	await reader(page).locator("[data-maximize]").click();
	const scroll = reader(page).locator(".article-scroll");
	expect(await scroll.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
	await expect(scroll).toHaveCSS("color-scheme", "light");
	const daylightColors = await scroll.evaluate((el) => getComputedStyle(el).scrollbarColor);
	await setTheme(page, "night");
	await expect(scroll).toHaveCSS("color-scheme", "dark");
	const edge = await scroll.evaluate((el) => {
		const rect = el.getBoundingClientRect();
		return { x: rect.right - 3, y: rect.top + rect.height / 2 };
	});
	await page.mouse.move(edge.x, edge.y);
	await expect(scroll).toHaveCSS("scrollbar-color", /rgba\(0, 0, 0, 0\)$/);
	await expect(scroll).not.toHaveCSS("scrollbar-color", daylightColors);
});
