import { expect, test } from "@playwright/test";

test("resizing the desktop reader reflows the article and keeps settings in the topbar", async ({
	page,
}) => {
	await page.goto("/blog/the-craft-still-lives/");
	const reader = page.locator(".window-article.active");
	const pane = reader.locator(".window-content");
	const handle = reader.locator("[data-resize='se']");
	const contents = reader.getByRole("button", { name: "Contents" });
	const settings = reader.getByRole("button", { name: "Reading settings" });
	const bar = page.locator("[data-app-slot]");
	const sage = bar.getByRole("button", { name: "Sage tone" });
	const large = bar.getByRole("radio", { name: "Large", exact: true });
	const outline = reader.locator(".article-outline");
	async function resizeTo(width: number) {
		const start = await handle.boundingBox();
		if (!start) {
			throw new Error("Missing reader resize handle");
		}
		const delta = width - (await pane.evaluate((el) => el.clientWidth));
		const x = start.x + start.width / 2;
		const y = start.y + start.height / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + delta, y, { steps: 4 });
		await page.mouse.up();
		await expect.poll(() => pane.evaluate((el) => el.clientWidth)).toBe(width);
	}

	await expect(reader).toHaveAccessibleName("The Craft Still Lives");
	await expect(reader.locator("[data-drag] h2")).toBeHidden();
	await resizeTo(1024);
	await expect(settings).toBeHidden();
	await expect(reader).toHaveAttribute("data-spread", "compact");
	await contents.click();
	await expect(outline).toBeVisible();
	await page.keyboard.press("Escape");
	await sage.click();
	await large.check();
	await expect(reader).toHaveAttribute("data-tone", "sage");

	await resizeTo(300);
	await expect(settings).toBeHidden();
	await expect(sage).toBeVisible();
	await expect(large).toBeChecked();

	await page.locator('.desktop-dock [data-open="/blog/"]').click();
	const blog = page.locator(".window-writing.active");
	await expect(bar).toBeEmpty();
	await expect(page.locator(".window-article .reader-corner")).toBeHidden();
	await blog.locator("[data-close]").click();
	await expect(large).toBeChecked();

	await resizeTo(1025);
	await expect(reader).toHaveAttribute("data-spread", "wide");
	await expect(contents).toBeHidden();
	await expect(outline).toBeVisible();
	await expect(sage).toHaveAttribute("aria-pressed", "true");
	await expect(large).toBeChecked();
});

test("Reader uses the article popup through 1024px and the topbar from 1025px", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1024, height: 844 });
	await page.goto("/blog/the-craft-still-lives/");
	const sample = page.locator(".window-article:not([inert])");
	await expect(sample).toHaveAttribute("data-spread", "compact");
	const settings = sample.getByRole("button", { name: "Reading settings" });
	const contents = sample.getByRole("button", { name: "Contents" });
	await page.setViewportSize({ width: 300, height: 844 });
	await settings.click();
	const sheet = sample.locator(".page-sheet");
	await expect(sample.getByRole("button", { name: "Sage tone" })).toBeVisible();
	await page.keyboard.press("Escape");
	await contents.click();
	await expect(sample.locator(".article-outline")).toBeVisible();
	await page.setViewportSize({ width: 1025, height: 844 });
	await expect(sample.locator("[data-drag]")).toBeVisible();
	await expect(sample).toHaveAttribute("data-spread", "compact");
	await expect(contents).toBeVisible();
	await expect(settings).toBeHidden();
	const bar = page.locator("[data-app-slot]");
	await expect(bar.getByRole("button", { name: "Sage tone" })).toBeVisible();
	await bar.getByRole("button", { name: "Reading settings" }).click();
	await expect(sheet.getByRole("radio")).toHaveCount(4);
});

test("up to 1280px the reader's sizes fold into a popup so the dock keeps its labels", async ({
	page,
}) => {
	await page.goto("/blog/the-craft-still-lives/");
	const slot = page.locator("[data-app-slot]");
	const dock = page.locator(".dock-destinations");
	for (const width of [1025, 1051, 1100, 1200, 1280]) {
		await page.setViewportSize({ width, height: 820 });
		await expect(slot.getByRole("button", { name: "Reading settings" })).toBeVisible();
		await expect(slot.locator(".type-choices")).toHaveCount(0);
		await expect(slot.locator("[data-quick-tone]:visible")).toHaveCount(4);
		expect(await dock.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
	}
	await page.setViewportSize({ width: 1281, height: 820 });
	await expect(slot.locator(".type-choices")).toBeVisible();
	await expect(slot.getByRole("button", { name: "Reading settings" })).toBeHidden();
	expect(await dock.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});
