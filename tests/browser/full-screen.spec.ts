import assert from "node:assert/strict";
import { expect, test } from "@playwright/test";

// Full screen is the same in every app, on the pattern the reader set.
for (const [path, frame] of [
	["/about/", ".window-about"],
	["/blog/", ".window-writing"],
	["/experiments/", ".window-experiments"],
	["/wallpaper-studio/", ".window-wallpaper"],
	["/status/404/", ".window-not-found"],
] as const) {
	test(`${path} goes full screen behind a frame tab and Escape restores it`, async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto(path);
		const win = page.locator(`${frame}.active`);
		const title = await win.getAttribute("data-title");
		await win.locator("[data-drag] [data-maximize]").click();
		await expect(win).toHaveClass(/maximized/);
		const tab = win.locator(":scope > .window-actions");
		await expect(win.locator("[data-drag]")).toBeHidden();
		await expect(tab.locator("[data-close]")).toBeVisible();
		await expect(tab.locator("[data-maximize]")).toHaveAccessibleName(`Restore ${title}`);
		const topbar = await page.locator(".world-bar").boundingBox();
		assert.ok(topbar);
		await expect
			.poll(() => tab.boundingBox())
			.toMatchObject({ x: 0, y: topbar.y + topbar.height + 4 });
		await expect(tab).toHaveCSS("padding", "4px 8px 4px 4px");
		const viewport = { x: 0, y: 0, width: 1440, height: 900 };
		await expect.poll(() => win.boundingBox()).toEqual(viewport);
		const pane = win.locator(".window-content");
		expect(await pane.boundingBox()).toEqual(viewport);
		await expect(pane).toHaveCSS("border-radius", "0px");
		// The tab's row stands in for the header's, so content starts clear of the topbar and tab.
		await expect(pane).toHaveCSS("padding-top", `${topbar.y + topbar.height + 40}px`);
		await page.keyboard.press("Escape");
		await expect(win).not.toHaveClass(/maximized/);
		await expect(win.locator("[data-drag]")).toBeVisible();
		await expect(win.locator("[data-drag] [data-maximize]")).toHaveAccessibleName(
			`Maximize ${title}`,
		);
	});
}

test("the frame tab stays pinned while a full-screen pane scrolls under the topbar", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1025, height: 415 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/about/");
	const win = page.locator(".window-about.active");
	await win.locator("[data-maximize]").click();
	await expect.poll(() => win.boundingBox()).toEqual({ x: 0, y: 0, width: 1025, height: 415 });
	const tab = win.locator(":scope > .window-actions");
	const pane = win.locator(".window-content");
	const heading = win.getByRole("heading", { level: 1 });
	const pinned = await tab.boundingBox();
	const start = await heading.boundingBox();
	assert.ok(pinned && start);
	expect(start.y).toBeGreaterThan(pinned.y + pinned.height);
	await page.mouse.move(512, 300);
	await page.mouse.wheel(0, 300);
	await expect.poll(() => pane.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
	// The pane scrolls, not the window, so the tab never moves.
	expect(await win.evaluate((el) => el.scrollTop)).toBe(0);
	expect(await tab.boundingBox()).toEqual(pinned);
	expect((await heading.boundingBox())?.y).toBeLessThan(start.y);
	await tab.locator("[data-maximize]").click();
	await expect(win).not.toHaveClass(/maximized/);
	await expect(win.locator("[data-drag] [data-maximize]")).toBeVisible();
});

test("bringing a full-screen window forward focuses its frame tab", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/blog/");
	const blog = page.locator(".window-writing");
	await blog.locator("[data-maximize]").click();
	await expect(blog).toHaveClass(/maximized/);
	await page.locator('[data-app="about"]').click();
	await expect(page.locator(".window-about")).toHaveClass(/active/);
	await page.locator('[data-app="blog"]').click();
	await expect(blog).toHaveClass(/active/);
	await expect(blog.locator(":scope > .window-actions [data-maximize]")).toBeFocused();
});

test("Escape closes an open popover before it restores a full-screen window", async ({ page }) => {
	// At this width the reader keeps its settings in a popover rather than in the topbar.
	await page.setViewportSize({ width: 1050, height: 820 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/blog/the-craft-still-lives/");
	const reader = page.locator(".window-article:not([inert])");
	await reader.locator("[data-maximize]").click();
	await expect(reader).toHaveClass(/maximized/);
	await page.getByRole("button", { name: "Reading settings" }).click();
	const sheet = reader.locator(".page-sheet");
	await expect(sheet).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(sheet).toBeHidden();
	await expect(reader).toHaveClass(/maximized/);
	await page.keyboard.press("Escape");
	await expect(reader).not.toHaveClass(/maximized/);
});

test("a full-screen window lives in the address, so its link opens full screen", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	const gate = Promise.withResolvers<void>();
	await page.route("**/*.js", async (route) => {
		await gate.promise;
		await route.continue();
	});
	await page.goto("/blog/the-craft-still-lives/?full=true", { waitUntil: "commit" });
	// The window waits for the shell rather than flash at its usual size first.
	await expect(page.locator("html")).toHaveAttribute("data-desktop-start", "restore");
	await expect(page.locator(".world")).toBeHidden();
	gate.resolve();
	const reader = page.locator(".window-article.active");
	await expect(reader).toHaveClass(/maximized/);
	await expect(reader.locator(":scope > .window-actions")).toBeVisible();
	await expect.poll(() => reader.boundingBox()).toEqual({ x: 0, y: 0, width: 1440, height: 900 });
	await page.keyboard.press("Escape");
	await expect(reader).not.toHaveClass(/maximized/);
	await expect(page).toHaveURL(/\/blog\/the-craft-still-lives\/$/);
	await reader.locator("[data-drag] [data-maximize]").click();
	await expect(page).toHaveURL(/\/blog\/the-craft-still-lives\/\?full=true$/);
	await page.locator('[data-app="about"]').click();
	await expect(page).toHaveURL(/\/about\/$/);
	await page.goBack();
	await expect(page).toHaveURL(/\?full=true$/);
	await expect(reader).toHaveClass(/maximized/);
});
