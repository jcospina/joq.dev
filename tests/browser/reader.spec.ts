import { expect, type Page, test } from "@playwright/test";
import { setTheme } from "./light";

const articlePath = "/blog/the-craft-still-lives/";
const reader = (page: Page) => page.locator(".window-article:not([inert])");
test("the cover ships its byline inside the article without JavaScript", async ({ browser }) => {
	const page = await browser.newPage({ javaScriptEnabled: false });
	await page.goto(articlePath);
	const sample = reader(page);
	await expect(sample.locator(".article-opening [data-byline]")).toContainText(
		/Juan Camilo Ospina.*min read/s,
	);
	await page.close();
});

test("a phone without JavaScript keeps the contents inside the article", async ({ browser }) => {
	const page = await browser.newPage({
		javaScriptEnabled: false,
		viewport: { width: 390, height: 844 },
	});
	await page.goto(articlePath);
	await expect(reader(page).locator(".article-outline")).toBeVisible();
	await expect(reader(page).getByRole("button", { name: "Contents" })).toBeHidden();
	await page.close();
});

test("Waypoints progress follows reading and the reader controls show", async ({ page }) => {
	await page.goto(articlePath);
	const sample = reader(page);
	await sample
		.locator(".article-body h2")
		.nth(2)
		.evaluate((el) => el.scrollIntoView());
	await expect(sample.locator(".article-outline a").nth(2)).toHaveAttribute(
		"aria-current",
		"location",
	);
	const current = sample.locator(".article-outline a[aria-current]");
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

test("each contents segment fills as its section is read", async ({ page }) => {
	await page.goto(articlePath);
	const sample = reader(page);
	const links = sample.locator(".article-outline a");
	const scroll = sample.locator(".article-scroll");
	await expect(links.first()).toHaveAttribute("aria-description", "0% read");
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

test("an article that loads slowly still opens in the full reading layout", async ({ page }) => {
	await page.goto("/blog/");
	await expect(page.locator("html")).toHaveAttribute("data-window-templates", "ready");
	// Slower than the desktop's 150 ms grace, so the loading window shows first.
	await page.route(`**${articlePath}`, async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 600));
		await route.continue();
	});
	await page.getByRole("link", { name: "The Craft Still Lives" }).click();
	await expect(page.locator("[data-window]").getByRole("status")).toHaveText("Loading…");
	await expect(reader(page).locator(".article-outline")).toBeVisible();
	await expect(reader(page).getByRole("button", { name: "Contents" })).toBeHidden();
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

test("a maximized reader keeps its frame controls while the article scrolls", async ({ page }) => {
	await page.goto(articlePath);
	const sample = reader(page);
	await sample.locator("[data-maximize]").click();
	await expect(sample).toHaveClass(/maximized/);
	const tab = sample.locator(":scope > .window-actions");
	await expect(tab).toBeVisible();
	await sample.locator(".article-scroll").evaluate((el) => {
		el.scrollTop = 1200;
	});
	await expect(tab).toBeInViewport();
	await tab.locator("[data-maximize]").click();
	await expect(sample).not.toHaveClass(/maximized/);
	await expect(sample.locator("[data-drag] [data-maximize]")).toBeVisible();
});

test("changing viewport moves the same size controls", async ({ page }) => {
	await page.goto(articlePath);
	const sample = reader(page);
	await page.getByRole("button", { name: "Sepia tone" }).click();
	await page.getByRole("radio", { name: "Large", exact: true }).check();
	await expect(page.locator(".page-key")).toBeHidden();
	await sample.locator("[data-maximize]").click();
	await page.setViewportSize({ width: 1050, height: 820 });
	await page.getByRole("button", { name: "Reading settings" }).click();
	const sheet = sample.locator(".page-sheet");
	await expect(sheet.locator("[data-quick-tone],select")).toHaveCount(0);
	await expect(sheet.getByRole("radio", { name: "Large", exact: true })).toBeChecked();
	await page.setViewportSize({ width: 1440, height: 900 });
	await expect(sheet).toBeHidden();
	await expect(sample).toHaveAttribute("data-tone", "sepia");
	await page.locator('.desktop-dock [data-open="/blog/"]').click();
	const blog = page.locator(".window-writing.active");
	await blog.locator("[data-maximize]").click();
	await blog.locator(".window-actions [data-close]").click();
	await expect(sample).toHaveClass(/active/);
});

test("phone reading settings survive a trip to the Blog and Back", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(articlePath);
	await expect(page.locator("html")).toHaveClass(/mobile-ready/);
	const sample = reader(page);
	await expect(sample.locator("[data-drag]")).toBeHidden();
	await expect(page.locator(".world-bar .page-commands")).toHaveCount(0);
	await sample.getByRole("button", { name: "Reading settings" }).click();
	await sample.getByRole("button", { name: "Sage tone" }).click();
	await page.keyboard.press("Escape");
	await page.getByRole("button", { name: "Reading settings" }).click();
	const sheet = sample.locator(".page-sheet");
	await expect(sheet.getByRole("radio")).toHaveCount(4);
	await expect(sheet.locator("[data-quick-tone]:visible")).toHaveCount(4);
	await expect(sample.locator(".reader-corner .page-key")).toBeInViewport();
	await expect(page.locator(".world-bar .page-key")).toHaveCount(0);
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
	await expect(links.nth(2)).toHaveAttribute("aria-current", "location");
	await headings.nth(1).evaluate((el) => el.scrollIntoView({ block: "start" }));
	await expect(links.nth(1)).toHaveAttribute("aria-current", "location");
	await expect(nav).toBeInViewport();
	await setTheme(page, "night");
	await expect(active).toBeVisible();
	await page.setViewportSize({ width: 390, height: 820 });
	await sample.getByRole("button", { name: "Contents" }).click();
	await expect(links.last()).toBeVisible();
	await links.last().click();
	await expect(headings.last()).toBeFocused();
	await expect(nav).toBeHidden();
});
