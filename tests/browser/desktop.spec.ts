import assert from "node:assert/strict";
import { expect, type Page, test } from "@playwright/test";

for (const [width, height] of [
	[1440, 900],
	[768, 480],
	[390, 844],
] as const) {
	test(`windows can be dragged to the desktop edges at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/blog/");
		await expect(page.locator("html")).toHaveClass("desktop-ready");
		const win = page.locator(".window-writing");
		const title = win.locator("[data-drag]");
		const bar = await page.locator(".world-bar").boundingBox();
		if (!bar) {
			throw new Error("Menu bar is missing");
		}
		async function dragTo(x: number, y: number) {
			await title.hover({ position: { x: 20, y: 20 } });
			await page.mouse.down();
			await page.mouse.move(x, y);
			await page.mouse.up();
			const bounds = await win.boundingBox();
			if (!bounds) {
				throw new Error("Writing window is missing");
			}
			return bounds;
		}
		const topLeft = await dragTo(0, 0);
		expect(topLeft.x).toBe(0);
		expect(topLeft.y).toBe(bar.y + bar.height);
		const bottomRight = await dragTo(width - 1, height - 1);
		expect(bottomRight.x + bottomRight.width).toBe(width);
		expect(bottomRight.y + bottomRight.height).toBe(height);
	});
}

test("About and both bars paint the correct state on first visit and reload", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.addInitScript(() => {
		document.addEventListener(
			"windowmotion",
			() => document.documentElement.setAttribute("data-observed-motion", ""),
			true,
		);
	});

	// Hold the deferred client so the server-rendered window can be checked before startup.
	const about = page.locator(".window-about");
	const start = await pauseClient(page);
	await page.goto("/", { waitUntil: "commit" });
	await expect(about).toBeVisible();
	await expect(about).toHaveCSS("position", "absolute");
	const bounds = () =>
		about.evaluate((node: HTMLElement) => [
			node.offsetLeft,
			node.offsetTop,
			node.offsetWidth,
			node.offsetHeight,
		]);
	const initialBounds = await bounds();
	await checkPendingBars(page);
	start();
	const html = page.locator("html");
	await expect(html).toHaveClass("desktop-ready");
	await checkReadyBars(page, true);
	expect(await bounds()).toEqual(initialBounds);
	await expect(html).not.toHaveAttribute("data-observed-motion");
	await page.unroute("**/*.js");

	await about.locator("[data-close]").click();
	await expect(page.locator('[data-app="about"]')).toHaveAccessibleName("Open About me");
	const resume = await pauseClient(page);
	await page.reload({ waitUntil: "commit" });
	await expect(about).toBeAttached();
	await expect(about).toBeHidden();
	await checkPendingBars(page);
	resume();
	await expect(html).toHaveClass("desktop-ready");
	await expect(about).toHaveCount(0);
	await checkReadyBars(page, false);
	await expect(html).not.toHaveAttribute("data-observed-motion");
	await page.locator('[data-app="about"]').click();
	await expect(about).toBeVisible();
	await expect(html).toHaveAttribute("data-observed-motion", "");
});

test("production apps retain routes, reading view, and taskbar actions", async ({ page }) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	await expect(page.locator(".window-about")).toBeVisible();
	await page.locator('[data-app="writing"]').click();
	await expect(page).toHaveURL(/\/blog\/$/);
	await page.getByRole("button", { name: "Try the reading view" }).click();
	await expect(page.locator("[data-reading-sample]")).toBeVisible();
	await page.reload();
	await expect(page.locator("[data-window]")).toHaveCount(2);
	await page.locator('[data-app="about"]').click();
	await expect(page.locator(".window-about [data-drag]")).toBeFocused();
	await expect(page).toHaveURL(/\/about\/$/);
	expect(errors).toEqual([]);
});

test("reduced-motion light controls", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	await expect(page.locator(".view-menu")).toHaveCount(0);
	await page.getByRole("button", { name: "Switch to dark mode" }).click();
	await expect(page.locator("#daylight")).toHaveValue("100");
	await page.screenshot({ path: "test-results/site-night.png" });
	await page.reload();
	await expect(page.locator("#daylight")).toHaveValue("100");
	await page.getByRole("button", { name: "Switch to light mode" }).click();
	await expect(page.locator("#daylight")).toHaveValue("0");
});

for (const width of [320, 390]) {
	test(`mobile layouts keep controls and windows reachable at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 844 });
		await page.goto("/");
		const about = page.locator(".window-about");
		await about.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
		const bounds = await about.boundingBox();
		if (!bounds) {
			throw new Error("About window is missing");
		}
		expect(bounds.x).toBeGreaterThanOrEqual(0);
		expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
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
	for (const path of ["/", "/about/", "/blog/"]) {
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
		if (response.url().startsWith("http://127.0.0.1") && response.status() >= 400) {
			failures.push(response.url());
		}
	});
	await page.goto("/");
	await page.locator('[data-app="writing"]').click();
	await expect(page.locator(".window-writing [data-read]")).toBeVisible();
	await page.waitForFunction(() =>
		[...document.querySelectorAll(".window")]
			.flatMap((el) => el.getAnimations())
			.every((animation) => animation.playState === "finished"),
	);
	const mask = await page
		.locator(".app-glyph")
		.first()
		.evaluate((el) => getComputedStyle(el).maskImage);
	expect(mask).not.toBe("none");
	expect(mask).toContain("/icons/phosphor/caret-down-duotone.");
	const about = await page.locator(".window-about").boundingBox();
	const desktop = await page.locator(".desktop").boundingBox();
	assert.ok(desktop);
	expect(about?.width).toBeCloseTo(desktop.width * 0.53, 0);
	await page.screenshot({ path: "test-results/site-desktop.png" });
	expect(failures).toEqual([]);
});

for (const width of [320, 1440]) {
	test(`Large print keeps app targets reachable at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 900 });
		await page.emulateMedia({ reducedMotion: "reduce" });
		// Old lab preferences must not bring back removed layouts.
		await page.addInitScript(() => localStorage.setItem("joq-desktop-dock", "quest-borderless"));
		await page.goto("/?dock=quest-gallery");
		await expect(
			page.locator("[data-appearance], [data-variant], .quest-paint, .story-art"),
		).toHaveCount(0);
		await expect(page.locator(".dock-app")).toHaveCount(2);
		for (const button of await page.locator(".dock-app").all()) {
			const box = await button.boundingBox();
			if (!box) {
				throw new Error("Missing app target");
			}
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
			expect(box.y + box.height).toBeLessThanOrEqual(901);
			expect(box.height).toBeGreaterThanOrEqual(44);
		}
		const about = await page.locator('[data-app="about"]').boundingBox();
		const writing = await page.locator('[data-app="writing"]').boundingBox();
		assert.ok(about);
		assert.ok(writing);
		expect(about.height).toBe(56);
		expect(about.width).toBeGreaterThan(writing.width);
		await expect(page.locator('[data-app="about"]')).toHaveAttribute("data-named", "");
		await page.locator('[data-app="writing"]').click();
		await expect(page.locator(".window-writing")).toBeVisible();
		await expect(page.locator('[data-app="writing"]')).toHaveAccessibleName("Focus Writing");
		await page.locator('[data-app="writing"]').click();
		await expect(page.locator(".window-writing .window-actions button")).toHaveCount(2);
		await page.locator(".window-writing [data-maximize]").click();
		await expect(page.locator(".window-writing")).toHaveClass(/maximized/);
		await expect(page.locator(".window-writing")).toBeVisible();
		await page.locator(".window-writing [data-close]").click();
		await page.screenshot({ path: `test-results/large-print-${width}.png` });
	});
}

async function checkPendingBars(page: Page) {
	for (const bar of [page.locator(".world-bar"), page.locator(".tide-dock")]) {
		await expect(bar).toBeAttached();
		await expect(bar).toHaveCSS("visibility", "hidden");
	}
}

async function checkReadyBars(page: Page, aboutOpen: boolean) {
	const topbar = page.locator(".world-bar");
	await expect(topbar).toBeVisible();
	await expect(page.locator(".tide-dock")).toBeVisible();
	await expect(topbar.getByText("About me", { exact: true })).toHaveCount(0);
	await expect(topbar.locator("#clock")).toHaveText(/^BOG \d\d:\d\d$/);
	await expect(page.locator('.dock-app[data-app="about"]')).toHaveAccessibleName(
		aboutOpen ? "Focus About me" : "Open About me",
	);
}

async function pauseClient(page: Page) {
	const gate = Promise.withResolvers<void>();
	await page.route("**/*.js", async (route) => {
		await gate.promise;
		await route.continue();
	});
	return gate.resolve;
}
