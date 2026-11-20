import assert from "node:assert/strict";
import { expect, type Locator } from "@playwright/test";

export async function selectAnotherPalette(studio: Locator) {
	const palettes = studio.locator("button[data-palette]");
	const active = palettes.and(studio.getByRole("button", { pressed: true }));
	await expect(active).toHaveCount(1);
	const choice = palettes.and(studio.getByRole("button", { pressed: false })).first();
	await expect(choice).toHaveAccessibleName(/\S/);
	const id = await choice.getAttribute("data-palette");
	assert.ok(id);
	await choice.click();
	await expect(active).toHaveCount(1);
	await expect(active).toHaveAttribute("data-palette", id);
	return id;
}
