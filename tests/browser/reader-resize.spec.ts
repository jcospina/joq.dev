import { expect, test } from "@playwright/test";

test("resizing the desktop reader reflows the article and keeps settings in the topbar", async ({
	page,
}) => {
	await page.goto("/blog/reading-the-moon/");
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
		await expect(pane).toHaveCSS("width", `${width}px`);
	}

	await expect(reader).toHaveAccessibleName("Reading the Moon in shadow");
	await expect(reader.locator("[data-drag] h2")).toBeHidden();
	await resizeTo(1024);
	await expect(settings).toBeHidden();
	await expect(reader).toHaveAttribute("data-spread", "compact");
	await expect(reader.locator(".article-end")).toHaveCSS("display", "grid");
	await expect(reader.locator(".article-scroll")).toHaveCSS("overflow-y", "auto");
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
	const hero = await reader.locator(".article-hero").boundingBox();
	const copy = await reader.locator(".opening-copy").boundingBox();
	expect(copy && hero && copy.y + copy.height <= hero.y).toBe(true);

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
	await page.goto("/blog/reading-the-moon/");
	const sample = page.locator(".window-article:not([inert])");
	await expect(sample).toHaveAttribute("data-spread", "compact");
	const settings = sample.getByRole("button", { name: "Reading settings" });
	const contents = sample.getByRole("button", { name: "Contents" });
	const copy = await sample.locator(".opening-copy").boundingBox();
	const hero = await sample.locator(".article-hero").boundingBox();
	expect(copy && hero && copy.y + copy.height <= hero.y).toBe(true);
	await expect(contents).toHaveCSS("height", "28px");
	const styles = ["height", "border", "border-radius", "font-family", "background-color"];
	for (const property of styles) {
		await expect(contents).toHaveCSS(
			property,
			await settings.evaluate((el, key) => getComputedStyle(el).getPropertyValue(key), property),
		);
	}
	await page.setViewportSize({ width: 300, height: 844 });
	const right = (el: Element) => el.getBoundingClientRect().right;
	expect(await contents.evaluate(right)).toBe(await settings.evaluate(right));
	await settings.click();
	const sheet = sample.locator(".page-sheet");
	await expect(sheet).toHaveCSS("width", "284px");
	await expect(sheet.locator(".direct-tools")).toHaveCSS("flex-wrap", "wrap");
	await expect(sheet.locator(".type-choices legend")).toHaveCSS("position", "static");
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
