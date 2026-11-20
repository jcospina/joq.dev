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
		const title = win.locator("[data-drag]").getByRole("heading");
		const close = await win.getByRole("button", { name: "Close Blog" }).boundingBox();
		const maximize = await win.getByRole("button", { name: "Maximize Blog" }).boundingBox();
		const heading = await title.boundingBox();
		const frame = await win.boundingBox();
		assert.ok(close && maximize && heading && frame);
		expect(close.x + close.width).toBeLessThanOrEqual(maximize.x);
		expect(maximize.x + maximize.width).toBeLessThanOrEqual(heading.x);
		expect(frame.x + frame.width - (heading.x + heading.width)).toBeCloseTo(close.x - frame.x, 0);
		expect(heading.x).toBeGreaterThan(frame.x + frame.width / 2);
		const bar = await page.locator(".world-bar").boundingBox();
		if (!bar) {
			throw new Error("Menu bar is missing");
		}
		async function dragTo(x: number, y: number) {
			await title.hover();
			await page.mouse.down();
			await page.mouse.move(x, y);
			await page.mouse.up();
			const bounds = await win.boundingBox();
			if (!bounds) {
				throw new Error("Blog window is missing");
			}
			return bounds;
		}
		const topLeft = await dragTo(0, 0);
		expect(topLeft.x).toBe(0);
		expect(topLeft.y).toBe(bar.y + bar.height);
		const bottomRight = await dragTo(width - 1, height - 1);
		const desktop = await page.locator("#desktop").boundingBox();
		assert.ok(desktop);
		expect(bottomRight.x + bottomRight.width).toBe(width);
		expect(bottomRight.y + bottomRight.height).toBe(desktop.y + desktop.height);
	});
}

test("About and both bars paint the correct state on first visit and reload", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.addInitScript(() => {
		function sampleFirstDockFrame() {
			const face = document.querySelector('.dock-app[data-app="about"] .action-surface');
			if (!face?.checkVisibility({ visibilityProperty: true })) {
				requestAnimationFrame(sampleFirstDockFrame);
				return;
			}
			face.setAttribute("data-first-opacity", getComputedStyle(face).opacity);
		}
		requestAnimationFrame(sampleFirstDockFrame);
		document.addEventListener(
			"windowmotion",
			() => document.documentElement.setAttribute("data-observed-motion", ""),
			true,
		);
	});

	// Hold the deferred client so the server-rendered window can be checked before startup.
	const about = page.locator(".window-about");
	const aboutTask = page.locator('[data-app="about"]');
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
	await checkPendingBars(page);
	const initialBounds = await bounds();
	start();
	const html = page.locator("html");
	await expect(html).toHaveClass("desktop-ready");
	await checkReadyBars(page, true);
	await expect(aboutTask.locator(".action-surface")).toHaveAttribute("data-first-opacity", "1");
	expect(await bounds()).toEqual(initialBounds);
	await expect(html).not.toHaveAttribute("data-observed-motion");
	await page.unroute("**/*.js");

	await about.locator("[data-close]").click();
	await expect(aboutTask).toHaveAccessibleName("Open About me");
	await expect(aboutTask).toHaveAttribute("aria-current", "false");
	await expect(aboutTask).toBeFocused();
	await page.locator("#daylight").focus();
	await page.keyboard.press("F6");
	await expect(aboutTask).toBeFocused();
	const resume = await pauseClient(page);
	await page.reload({ waitUntil: "commit" });
	await expect(about).toBeAttached();
	await expect(about).toBeHidden();
	await checkPendingBars(page);
	resume();
	await expect(html).toHaveClass("desktop-ready");
	await expect(about).toHaveCount(0);
	await checkReadyBars(page, false);
	await expect(aboutTask.locator(".action-surface")).toHaveAttribute("data-first-opacity", "0");
	await expect(aboutTask).toHaveAttribute("aria-current", "false");
	await expect(html).not.toHaveAttribute("data-observed-motion");
	await aboutTask.click();
	await expect(about).toBeVisible();
	await expect(html).toHaveAttribute("data-observed-motion", "");
});

test("production apps retain routes and dock actions", async ({ page }) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	await expect(page.locator(".window-about")).toBeVisible();
	await page.locator('[data-app="writing"]').click();
	await expect(page).toHaveURL(/\/blog\/$/);
	await expect(page.getByRole("region", { name: "Blog", exact: true })).toBeVisible();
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
	await expect(page.locator(".window-writing .writing-content")).toBeVisible();
	await page.waitForFunction(() =>
		[...document.querySelectorAll(".window")]
			.flatMap((el) => el.getAnimations())
			.every((animation) => animation.playState === "finished"),
	);
	await expect(page.locator('[data-light-to="0"] .app-glyph')).toHaveCSS(
		"mask-image",
		/\/icons\/phosphor\/sun-fill\./,
	);
	await expect(page.locator('[data-light-to="100"] .app-glyph')).toHaveCSS(
		"mask-image",
		/\/icons\/phosphor\/moon-fill\./,
	);
	const about = await page.locator(".window-about").boundingBox();
	const desktop = await page.locator(".desktop").boundingBox();
	assert.ok(desktop);
	expect(about?.width).toBeCloseTo(desktop.width * 0.53, 0);
	await page.screenshot({ path: "test-results/site-desktop.png" });
	expect(failures).toEqual([]);
});

test("hovering the theme buttons rotates the sun and fills the moon", async ({ page }) => {
	await page.goto("/");
	const sun = page.getByRole("button", { name: "Switch to light mode" });
	const rays = sun.locator(".app-glyph");
	const moon = page.getByRole("button", { name: "Switch to dark mode" });
	const slider = page.getByRole("slider");
	const initialValue = await slider.inputValue();
	await sun.hover();
	await expect(rays).toHaveCSS("rotate", "135deg");
	await moon.hover();
	await expect(rays).toHaveCSS("rotate", "none");
	await expect(moon).toHaveCSS("mask-position", "-30% 130%", { pseudo: "after" });
	await slider.hover();
	await expect(moon).toHaveCSS("mask-position", "50% 50%", { pseudo: "after" });
	await expect(slider).toHaveValue(initialValue);

	await page.emulateMedia({ reducedMotion: "reduce" });
	await expect(rays).toHaveCSS("transition-duration", "0s");
	await expect(moon).toHaveCSS("transition-duration", "0s", { pseudo: "after" });
});

test("the theme slider and Bogotá clock fit at every header breakpoint", async ({ page }) => {
	await page.goto("/");
	const bar = page.locator(".world-bar");
	const slider = bar.getByRole("slider");
	const clock = bar.locator("time");
	await expect(page.locator("#launcher-toggle, #launcher")).toHaveCount(0);
	await expect(clock).toHaveText(/^BOG \d\d:\d\d$/);
	const controls = [bar.getByRole("link"), ...(await bar.getByRole("button").all()), slider, clock];
	for (const width of [320, 390, 700, 701, 767, 768, 1000, 1001, 1100, 1101, 1440]) {
		await page.setViewportSize({ width, height: 800 });
		for (const control of controls) {
			await expect(control).toBeInViewport({ ratio: 1 });
		}
		await expect(slider, `Theme slider at ${width}px`).toHaveCSS("width", "100px");
		await expect(slider).toHaveCSS("--slider-thumb-size", "12px");
	}
});

for (const [width, height, buttonWidth, buttonHeight, barHeight] of [
	[320, 640, 44, 44, 58],
	[1440, 900, 116, 48, 68],
	[3840, 2160, 140, 56, 82],
] as const) {
	test(`Dock shows icons and labels and fits a ${width} × ${height} viewport`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await page.emulateMedia({ reducedMotion: "reduce" });
		// Old lab preferences must not bring back removed layouts.
		await page.addInitScript(() => localStorage.setItem("joq-desktop-dock", "quest-borderless"));
		await page.goto("/?dock=quest-gallery");
		await expect(
			page.locator("[data-appearance], [data-variant], .quest-paint, .story-art"),
		).toHaveCount(0);
		const dock = page.getByRole("navigation", { name: "Dock" });
		await expect(dock).toHaveCSS("height", `${barHeight}px`);
		const buttons = dock.getByRole("button");
		await expect(buttons).toHaveCount(3);
		for (const button of await buttons.all()) {
			expect((await button.boundingBox())?.width).toBeGreaterThanOrEqual(buttonWidth);
			const label = button.locator(".dock-label");
			expect(
				await label.evaluate((el) => {
					const text = document.createRange();
					text.selectNodeContents(el.querySelector("[data-lit-ink]") ?? el);
					const bounds = text.getBoundingClientRect();
					const face = el.closest("button")?.getBoundingClientRect();
					return face && bounds.left >= face.left && bounds.right <= face.right;
				}),
			).toBe(true);
			await expect(button).toHaveCSS("height", `${buttonHeight}px`);
			await expect(button.locator(".app-glyph")).toBeInViewport({ ratio: 1 });
			await expect(button.locator(".dock-label")).toBeInViewport({ ratio: 1 });
		}
		await page.keyboard.press("Tab");
		await buttons.first().focus();
		await expect(buttons.first()).toHaveCSS("outline-offset", "-3px");
		const initialBounds = await dock.boundingBox();
		await expect(page.locator('[data-app="about"]')).toHaveAttribute("aria-current", "true");
		await page.locator('[data-app="writing"]').click();
		await expect(page.locator(".window-writing")).toBeVisible();
		await expect(page.locator('[data-app="writing"]')).toHaveAccessibleName("Focus Blog");
		await expect(page.locator('[data-app="writing"]')).toHaveAttribute("aria-current", "true");
		expect(await dock.boundingBox()).toEqual(initialBounds);
		await page.locator('[data-app="writing"]').click();
		await expect(page.locator(".window-writing .window-actions button")).toHaveCount(2);
		await page.locator(".window-writing [data-maximize]").click();
		await expect(page.locator(".window-writing")).toHaveClass(/maximized/);
		await expect(page.locator(".window-writing")).toBeVisible();
		if (buttonHeight === 44) {
			const win = await page.locator(".window-writing").boundingBox();
			assert.ok(win && initialBounds);
			expect(win.y + win.height).toBeLessThanOrEqual(initialBounds.y);
		}
		await page.locator(".window-writing [data-close]").click();
		await page.screenshot({ path: `test-results/dock-${width}.png` });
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
