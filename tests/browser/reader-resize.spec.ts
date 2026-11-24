import { expect, test } from "@playwright/test";

test("resizing the reader switches its cover, outline and settings inside the desktop", async ({
	page,
}) => {
	await page.goto("/blog/reading-the-moon/");
	const reader = page.locator(".window-article.active");
	const pane = reader.locator(".window-content");
	const handle = reader.locator("[data-resize='se']");
	const contents = reader.getByRole("button", { name: "Contents" });
	const settings = reader.getByRole("button", { name: "Reading settings" });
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
	await expect(reader).toHaveAttribute("data-spread", "compact");
	await expect(reader.locator(".article-end")).toHaveCSS("display", "grid");
	await expect(reader.locator(".article-scroll")).toHaveCSS("overflow-y", "auto");
	await expect(page.locator("[data-app-slot]")).toBeEmpty();
	await contents.click();
	await expect(outline).toBeVisible();
	await page.keyboard.press("Escape");
	await settings.click();
	const sheet = reader.locator(".page-sheet");
	await expect(sheet.locator(".direct-tools")).toHaveCSS("flex-wrap", "wrap");
	await expect(sheet.locator(".type-choices legend")).toHaveCSS("position", "static");
	await sheet.getByRole("button", { name: "Sage tone" }).click();
	await sheet.getByRole("radio", { name: "Large", exact: true }).check();
	await page.keyboard.press("Escape");

	await resizeTo(300);
	const right = (el: Element) => el.getBoundingClientRect().right;
	expect(await contents.evaluate(right)).toBe(await settings.evaluate(right));
	const hero = await reader.locator(".article-hero").boundingBox();
	const copy = await reader.locator(".opening-copy").boundingBox();
	expect(copy && hero && copy.y + copy.height <= hero.y).toBe(true);

	await settings.click();
	await expect(sheet).toHaveCSS("width", "284px");
	await page.keyboard.press("Escape");

	await resizeTo(1025);
	await expect(reader).toHaveAttribute("data-spread", "wide");
	await expect(contents).toBeHidden();
	await expect(outline).toBeVisible();
	const bar = page.locator("[data-app-slot]");
	await expect(bar.getByRole("button", { name: "Sage tone" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await expect(bar.getByRole("radio", { name: "Large", exact: true })).toBeChecked();
});
