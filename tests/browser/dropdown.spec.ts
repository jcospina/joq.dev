/// <reference types="node" />
import process from "node:process";
import { expect, test } from "@playwright/test";

test.skip(!process.env.PUBLISHING_FIXTURES, "Requires the test app fixture");

test("the dropdown fits a narrow screen and retains keyboard focus", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 720 });
	await page.goto("/publishing-test-app/");
	const main = page.getByRole("region", { name: "Discovered app" });
	const trigger = main.getByRole("combobox", { name: "Reading layout" });
	await expect(trigger).toHaveAttribute("aria-invalid", "true");
	await expect(main.getByRole("radio")).toHaveCount(0);
	await trigger.press("ArrowDown");
	const list = page.getByRole("listbox");
	const option = list.getByRole("option", { name: "Compact" });
	await option
		.locator("span")
		.first()
		.evaluate((el) => {
			el.textContent = "Uninterrupted".repeat(15);
		});
	await expect(list).toBeInViewport({ ratio: 1 });
	expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
	await trigger.press("End");
	await trigger.press("Enter");
	await expect(trigger).toBeFocused();
	await expect(main.locator("select")).toHaveValue("compact");
	await expect(trigger).toHaveAttribute("aria-invalid", "false");
});

test.describe("native fallback", () => {
	test.use({ javaScriptEnabled: false });
	test("reading layout remains a labelled select", async ({ page }) => {
		await page.goto("/publishing-test-app/");
		const select = page
			.getByRole("region", { name: "Discovered app" })
			.getByRole("combobox", { name: "Reading layout" });
		await select.selectOption("compact");
		await expect(select).toHaveValue("compact");
	});
});
