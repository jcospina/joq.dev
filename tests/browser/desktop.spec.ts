import { expect, test } from "@playwright/test";

for (const [width, height] of [
	[1440, 900],
	[768, 480],
	[390, 844],
]) {
	test(`windows can be dragged to the desktop edges at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/notes/");
		await expect(page.locator("html")).toHaveClass("desktop-ready");
		const win = page.locator(".window-notes");
		const title = win.locator("[data-drag]");
		const bar = await page.locator(".world-bar").boundingBox();
		if (!bar) throw new Error("Menu bar is missing");
		async function dragTo(x: number, y: number) {
			await title.hover({ position: { x: 20, y: 20 } });
			await page.mouse.down();
			await page.mouse.move(x, y);
			await page.mouse.up();
			const bounds = await win.boundingBox();
			if (!bounds) throw new Error("Notes window is missing");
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
	const topbar = page.locator(".world-bar");
	const taskbar = page.locator(".tide-dock");
	const aboutButton = page.locator('.dock-app[data-app="about"]');
	async function checkPendingBars() {
		for (const bar of [topbar, taskbar]) {
			await expect(bar).toBeAttached();
			await expect(bar).toHaveCSS("visibility", "hidden");
		}
	}
	async function checkReadyBars(activeName: string, aboutOpen: boolean) {
		await expect(topbar).toBeVisible();
		await expect(taskbar).toBeVisible();
		await expect(topbar.locator("[data-active-name]")).toHaveText(activeName);
		await expect(topbar.locator("#clock")).toHaveText(/^BOG \d\d:\d\d$/);
		await expect(aboutButton).toHaveAccessibleName(aboutOpen ? "Focus About me" : "Open About me");
	}
	async function pauseClient() {
		const gate = Promise.withResolvers<void>();
		await page.route("**/*.js", async (route) => {
			await gate.promise;
			await route.continue();
		});
		return gate.resolve;
	}
	const start = await pauseClient();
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
	await checkPendingBars();
	start();
	const html = page.locator("html");
	await expect(html).toHaveClass("desktop-ready");
	await checkReadyBars("About me", true);
	expect(await bounds()).toEqual(initialBounds);
	await expect(html).not.toHaveAttribute("data-observed-motion");
	await page.unroute("**/*.js");

	await about.locator("[data-close]").click();
	await expect(page.locator('[data-app="about"]')).toHaveAccessibleName("Open About me");
	const resume = await pauseClient();
	await page.reload({ waitUntil: "commit" });
	await expect(about).toBeAttached();
	await expect(about).toBeHidden();
	await checkPendingBars();
	resume();
	await expect(html).toHaveClass("desktop-ready");
	await expect(about).toHaveCount(0);
	await checkReadyBars("Desktop", false);
	await expect(html).not.toHaveAttribute("data-observed-motion");
	await page.locator('[data-app="about"]').click();
	await expect(about).toBeVisible();
	await expect(html).toHaveAttribute("data-observed-motion", "");
});

test("production apps retain routes, notes, reading state, and taskbar actions", async ({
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
	await page.reload();
	await expect(page.locator("[data-note]")).toHaveValue(
		"A note that survives closing immediately.",
	);
	await expect(page.locator("[data-window]")).toHaveCount(3);
	await page.locator('[data-app="notes"]').click();
	await expect(page.locator(".window-notes [data-drag]")).toBeFocused();
	await expect(page.locator(".window-notes")).toBeVisible();
	expect(errors).toEqual([]);
});

test("timer and reduced-motion light controls", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/play/");
	await page.getByRole("button", { name: "Start", exact: true }).click();
	await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
	await page.getByRole("button", { name: "Pause", exact: true }).click();
	await expect(page.locator("[data-timer-status]")).toHaveText("Focus session paused.");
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
		if (!bounds) throw new Error("About window is missing");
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
		[...document.querySelectorAll(".window")]
			.flatMap((el) => el.getAnimations())
			.every((animation) => animation.playState === "finished"),
	);
	const mask = await page
		.locator(".app-glyph")
		.first()
		.evaluate((el) => getComputedStyle(el).maskImage);
	expect(mask).not.toBe("none");
	expect(mask).toContain("/_astro/");
	const about = await page.locator(".window-about").boundingBox();
	const desktop = await page.locator(".desktop").boundingBox();
	expect(about?.width).toBeCloseTo(desktop!.width * 0.53, 0);
	await page.screenshot({ path: "test-results/site-desktop.png" });
	expect(failures).toEqual([]);
});

for (const width of [320, 1440]) {
	test(`Continuous glass keeps app targets reachable at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 900 });
		await page.emulateMedia({ reducedMotion: "reduce" });
		// Old lab preferences must not bring back removed layouts.
		await page.addInitScript(() => localStorage.setItem("joq-desktop-dock", "quest-borderless"));
		await page.goto("/?dock=quest-gallery");
		await expect(
			page.locator("[data-appearance], [data-variant], .quest-paint, .story-art"),
		).toHaveCount(0);
		await expect(page.locator(".dock-app")).toHaveCount(4);
		for (const button of await page.locator(".dock-app").all()) {
			const box = await button.boundingBox();
			if (!box) throw new Error("Missing app target");
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
			expect(box.y + box.height).toBeLessThanOrEqual(901);
			expect(box.height).toBeGreaterThanOrEqual(44);
		}
		const about = await page.locator('[data-app="about"]').boundingBox();
		const writing = await page.locator('[data-app="writing"]').boundingBox();
		expect(Math.abs(about!.width - writing!.width)).toBeLessThan(2);
		await page.locator('[data-app="notes"]').click();
		await expect(page.locator(".window-notes")).toBeVisible();
		await expect(page.locator('[data-app="notes"]')).toHaveAccessibleName("Focus Notes");
		await page.locator('[data-app="notes"]').click();
		await expect(page.locator(".window-notes .window-actions button")).toHaveCount(2);
		await page.locator(".window-notes [data-maximize]").click();
		await expect(page.locator(".window-notes")).toHaveClass(/maximized/);
		await expect(page.locator(".window-notes")).toBeVisible();
		await page.locator(".window-notes [data-close]").click();
		await page.screenshot({ path: `test-results/continuous-glass-${width}.png` });
	});
}
