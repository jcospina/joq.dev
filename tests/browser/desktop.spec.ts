import assert from "node:assert/strict";
import { expect, type Page, test } from "@playwright/test";

for (const [width, height] of [
	[1440, 900],
	[1025, 480],
] as const) {
	test(`windows can be dragged to the desktop edges at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/blog/");
		await expect(page.locator("html")).toHaveClass("desktop-ready");
		const win = page.locator(".window-writing");
		const title = win.locator("[data-drag]").getByRole("heading");
		const close = await win.locator("[data-close]").boundingBox();
		const maximize = await win.locator("[data-maximize]").boundingBox();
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

test("each frame edge and corner resizes only the sides being dragged", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/blog/");
	const win = page.locator(".window-writing.active");
	// Drag left 8px and down 8px from each handle.
	for (const [edge, left, top, width, height] of [
		["n", 0, 8, 0, -8],
		["ne", 0, 8, -8, -8],
		["e", 0, 0, -8, 0],
		["se", 0, 0, -8, 8],
		["s", 0, 0, 0, 8],
		["sw", -8, 0, 8, 8],
		["w", -8, 0, 8, 0],
		["nw", -8, 8, 8, -8],
	] as const) {
		const box = await win.boundingBox();
		const handle = await win.locator(`[data-resize="${edge}"]`).boundingBox();
		assert.ok(box && handle);
		const x = handle.x + handle.width / 2;
		const y = handle.y + handle.height / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x - 8, y + 8);
		await page.mouse.up();
		expect(await win.boundingBox(), edge).toEqual({
			x: box.x + left,
			y: box.y + top,
			width: box.width + width,
			height: box.height + height,
		});
	}
});

test("About and the header paint the correct state on first visit and reload", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.addInitScript(() => {
		function sampleFirstDockFrame() {
			const face = document.querySelector('.dock-app[data-app="about"] [data-choice-face]');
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
	await expect(aboutTask.locator("[data-choice-face]")).toHaveAttribute("data-first-opacity", "1");
	expect(await bounds()).toEqual(initialBounds);
	await expect(html).not.toHaveAttribute("data-observed-motion");
	await page.unroute("**/*.js");

	await about.locator("[data-close]").click();
	await expect(aboutTask).toHaveAccessibleName(`Open ${await aboutTask.getAttribute("data-name")}`);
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
	await expect(aboutTask.locator("[data-choice-face]")).toHaveAttribute("data-first-opacity", "0");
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
	await expect(page.getByRole("region").and(page.locator(".window-writing"))).toBeVisible();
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
	await page.locator('[data-light-to="100"]').click();
	await expect(page.locator("#daylight")).toHaveValue("100");
	await page.screenshot({ path: "test-results/site-night.png" });
	await page.reload();
	await expect(page.locator("#daylight")).toHaveValue("100");
	await page.locator('[data-light-to="0"]').click();
	await expect(page.locator("#daylight")).toHaveValue("0");
});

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
	for (const endpoint of ["0", "100"]) {
		await expect(page.locator(`[data-light-to="${endpoint}"] .app-glyph`)).toHaveCSS(
			"mask-image",
			/url\(/,
		);
	}
	await page.screenshot({ path: "test-results/site-desktop.png" });
	expect(failures).toEqual([]);
});

test("hovering the theme buttons rotates the sun and fills the moon", async ({ page }) => {
	await page.goto("/");
	const sun = page.locator('[data-light-to="0"]');
	const rays = sun.locator(".app-glyph");
	const moon = page.locator('[data-light-to="100"]');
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
	for (const width of [1025, 1100, 1101, 1440]) {
		await page.setViewportSize({ width, height: 800 });
		for (const control of controls) {
			await expect(control).toBeInViewport({ ratio: 1 });
		}
		await expect(slider).toBeEnabled();
		const track = await slider.boundingBox();
		assert.ok(track && track.width > track.height, `Usable horizontal slider at ${width}px`);
	}
});

for (const [width, height] of [
	[1025, 580],
	[1440, 900],
	[3840, 2160],
] as const) {
	test(`Dock shows icons and labels and fits a ${width} × ${height} viewport`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/");
		const dock = page.getByRole("navigation", { name: "Dock" });
		await expect(dock).toBeInViewport({ ratio: 1 });
		const buttons = dock.getByRole("button");
		await expect(buttons.first()).toBeVisible();
		for (const button of await buttons.all()) {
			const box = await button.boundingBox();
			assert.ok(box && Math.min(box.width, box.height) >= 32, "Dock target must be at least 32px");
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
			await expect(button.locator(".app-glyph")).toBeInViewport({ ratio: 1 });
			await expect(button.locator(".dock-label")).toBeInViewport({ ratio: 1 });
		}
		await page.keyboard.press("Tab");
		await buttons.first().focus();
		await expect(buttons.first()).toBeFocused();
		await expect(buttons.first()).not.toHaveCSS("outline-style", "none");
		const initialBounds = await dock.boundingBox();
		await expect(page.locator('[data-app="about"]')).toHaveAttribute("aria-current", "true");
		await page.locator('[data-app="writing"]').click();
		await expect(page.locator(".window-writing")).toBeVisible();
		const writing = page.locator('[data-app="writing"]');
		await expect(writing).toHaveAccessibleName(`Focus ${await writing.getAttribute("data-name")}`);
		await expect(page.locator('[data-app="writing"]')).toHaveAttribute("aria-current", "true");
		expect(await dock.boundingBox()).toEqual(initialBounds);
		await page.locator('[data-app="writing"]').click();
		await expect(page.locator(".window-writing [data-close]")).toBeVisible();
		await page.locator(".window-writing [data-maximize]").click();
		await expect(page.locator(".window-writing")).toHaveClass(/maximized/);
		await expect(page.locator(".window-writing")).toBeVisible();
		expect(await page.locator(".window-writing").boundingBox()).toEqual({
			x: 0,
			y: 0,
			width,
			height,
		});
		await expect(dock).toBeInViewport({ ratio: 1 });
		expect(await dock.boundingBox()).toEqual(initialBounds);
		await page.locator(".window-writing [data-close]").click();
		await page.screenshot({ path: `test-results/dock-${width}.png` });
	});
}

async function checkPendingBars(page: Page) {
	for (const bar of [page.locator(".world-bar"), page.locator(".desktop-dock")]) {
		await expect(bar).toBeAttached();
		await expect(bar).toHaveCSS("visibility", "hidden");
	}
}

async function checkReadyBars(page: Page, aboutOpen: boolean) {
	const topbar = page.locator(".world-bar");
	await expect(topbar).toBeVisible();
	await expect(page.locator(".desktop-dock")).toBeVisible();
	const about = page.locator('.dock-app[data-app="about"]');
	const title = await about.getAttribute("data-name");
	assert.ok(title);
	await expect(about).toHaveAttribute("aria-current", String(aboutOpen));
	await expect(topbar.locator("#clock")).toHaveText(/^BOG \d\d:\d\d$/);
	await expect(about).toHaveAccessibleName(`${aboutOpen ? "Focus" : "Open"} ${title}`);
}

async function pauseClient(page: Page) {
	const gate = Promise.withResolvers<void>();
	await page.route("**/*.js", async (route) => {
		await gate.promise;
		await route.continue();
	});
	return gate.resolve;
}

test("maximized window controls scroll with the app header", async ({ page }) => {
	await page.setViewportSize({ width: 1025, height: 415 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/wallpaper-studio/");
	const win = page.locator(".window-wallpaper.active");
	const actions = win.locator(".window-actions");
	await actions.locator("[data-maximize]").click();
	const initial = await actions.boundingBox();
	const topbar = await page.locator(".world-bar").boundingBox();
	assert.ok(topbar);
	expect((await win.locator("[data-drag]").boundingBox())?.y).toBe(topbar.y + topbar.height);
	await page.mouse.move(8, 350);
	await page.mouse.wheel(0, 350);
	await expect.poll(() => win.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
	assert.ok(initial);
	expect((await actions.boundingBox())?.y).toBeLessThan(initial.y);
	await page.mouse.wheel(0, -350);
	await expect.poll(() => win.evaluate((el) => el.scrollTop)).toBe(0);
	await actions.locator("[data-maximize]").click();
	await expect(win).not.toHaveClass(/maximized/);
});
