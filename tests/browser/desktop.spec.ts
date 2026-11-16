import { expect, test } from "@playwright/test";

test("production apps retain routes, notes, reading state, and dock preferences", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	await expect(page.locator(".window-about")).toBeVisible();
	await page.locator('[data-app="writing"]').click();
	await expect(page).toHaveURL(/\/blog\/$/);
	await page.getByRole("button", { name: "Try the reading view" }).click();
	await expect(page.locator("[data-reading-sample]")).toBeVisible();
	await page.locator('[data-app="notes"]').click();
	await page.locator("[data-note]").fill("A note that survives closing immediately.");
	await page.locator(".window-notes [data-close]").click();
	await page.locator('[data-app="notes"]').click();
	await expect(page.locator("[data-note]")).toHaveValue(
		"A note that survives closing immediately.",
	);
	await page.getByRole("button", { name: "Dock appearance", exact: true }).click();
	for (const variant of ["pebble", "archipelago", "ribbon", "spine", "cove"]) {
		await page.locator(`[data-variant="${variant}"]`).click();
		await expect(page.locator(".world")).toHaveAttribute("data-dock", variant);
	}
	await page.getByRole("button", { name: "Close appearance" }).click();
	await page.reload();
	await expect(page.locator(".world")).toHaveAttribute("data-dock", "cove");
	await expect(page.locator("[data-note]")).toHaveValue(
		"A note that survives closing immediately.",
	);
	await expect(page.locator("[data-window]")).toHaveCount(3);
	await page.locator('[data-app="notes"]').click();
	await expect(page.locator(".window-notes")).toBeHidden();
	await page.locator('[data-app="notes"]').click();
	await expect(page.locator(".window-notes")).toBeVisible();
	expect(errors).toEqual([]);
});

test("timer, quiet mode, reset, and reduced-motion light controls", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/play/");
	await page.getByRole("button", { name: "Start", exact: true }).click();
	await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
	await page.getByRole("button", { name: "Pause", exact: true }).click();
	await expect(page.locator("[data-timer-status]")).toHaveText("Focus session paused.");
	await page.locator(".view-menu summary").click();
	await page.getByRole("button", { name: "Quiet mode", exact: true }).click();
	await expect(page.locator(".window-play")).toHaveClass(/maximized/);
	await page.locator('[data-app="about"]').click();
	await expect(page.locator(".world")).not.toHaveClass(/quiet/);
	await page.getByRole("button", { name: "Switch to dark mode" }).click();
	await expect(page.locator("#daylight")).toHaveValue("100");
	await page.screenshot({ path: "test-results/site-night.png" });
	await page.reload();
	await expect(page.locator("#daylight")).toHaveValue("100");
	await page.locator(".view-menu summary").click();
	await page.getByRole("button", { name: "Reset scene" }).click();
	await expect(page.locator("[data-window]")).toHaveCount(1);
	await expect(page.locator("#daylight")).toHaveValue("0");
});

for (const width of [320, 390]) {
	test(`mobile layouts keep controls and windows reachable at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 844 });
		await page.goto("/");
		await page.getByRole("button", { name: "Dock appearance", exact: true }).click();
		for (const variant of ["pebble", "archipelago", "ribbon", "spine", "cove"]) {
			await page.locator(`[data-variant="${variant}"]`).click();
			const bounds = await page.locator(".window-about").boundingBox();
			if (!bounds) throw new Error("About window is missing");
			expect(bounds.x).toBeGreaterThanOrEqual(0);
			expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
		}
		await page.getByRole("button", { name: "Close appearance" }).click();
		const appearance = await page.locator("[data-appearance]").boundingBox();
		if (!appearance) throw new Error("Appearance control is missing");
		expect(appearance.x + appearance.width).toBeLessThanOrEqual(width);
		await page.screenshot({ path: `test-results/site-mobile-${width}.png` });
		await page.locator('[data-app="about"]').focus();
		await page.keyboard.press("ArrowRight");
		await expect(page.locator('[data-app="writing"]')).toBeFocused();
		await page.keyboard.press("Enter");
		await expect(page.locator(".window-writing")).toBeVisible();
	});
}

test("static routes are readable without JavaScript", async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	for (const path of ["/", "/blog/", "/notes/", "/play/", "/apps/"]) {
		await page.goto(`http://127.0.0.1:14323${path}`);
		await expect(page.locator("[data-window]")).toBeVisible();
		await expect(page.locator(".static-navigation").first()).toBeVisible();
		expect(
			await page.locator("[data-window]").evaluate((el) => el.scrollHeight <= el.clientHeight + 2),
		).toBe(true);
	}
	await context.close();
});

test("desktop scene renders with no missing local assets", async ({ page }) => {
	const failures: string[] = [];
	page.on("response", (response) => {
		if (response.url().startsWith("http://127.0.0.1") && response.status() >= 400)
			failures.push(response.url());
	});
	await page.goto("/");
	await page.locator('[data-app="writing"]').click();
	await expect(page.locator(".window-writing [data-read]")).toBeVisible();
	await page.waitForFunction(() =>
		document.getAnimations().every((animation) => animation.playState === "finished"),
	);
	const mask = await page
		.locator(".app-glyph")
		.first()
		.evaluate((el) => getComputedStyle(el).maskImage);
	expect(mask).not.toBe("none");
	expect(mask).toContain("/_astro/");
	const about = await page.locator(".window-about").boundingBox();
	expect(about?.width).toBe(510);
	await page.screenshot({ path: "test-results/site-desktop.png" });
	expect(failures).toEqual([]);
});
