import { createHash } from "node:crypto";
import { type CDPSession, expect, type Locator, test } from "@playwright/test";
import { paintLight, setTheme } from "./light";

test("the visible wallpaper follows the theme switch and restores the same drawing", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/?lab=true");
	const wallpaper = page.locator(".desktop-wallpaper");
	const sample = async () => {
		await expect(wallpaper).toHaveAttribute("width", "1440");
		// Sample exposed wallpaper clear of the About window and desktop controls.
		return page.screenshot({ clip: { x: 8, y: 610, width: 30, height: 140 } });
	};
	const day = await sample();
	await paintLight(page, 50);
	const sunset = await sample();
	expect(sunset.equals(day)).toBe(false);
	await setTheme(page, "night");
	const night = await sample();
	expect(night.equals(sunset)).toBe(false);
	expect(night.equals(day)).toBe(false);
	await page.reload();
	expect((await sample()).equals(night)).toBe(true);
	await setTheme(page, "day");
	expect((await sample()).equals(day)).toBe(true);
});

const chrome = async (dock: Locator) =>
	dock.evaluate((el) => {
		const css = getComputedStyle(el);
		return [
			css.backdropFilter,
			css.borderRadius,
			css.fontFamily,
			css.boxShadow,
			css.getPropertyValue("--day-surface"),
			css.getPropertyValue("--night-surface"),
		];
	});

const setTransparency = (session: CDPSession, value: string) =>
	session.send("Emulation.setEmulatedMedia", {
		features: [
			{ name: "prefers-reduced-motion", value: "reduce" },
			{ name: "prefers-reduced-transparency", value },
		],
	});

test("the live lab uses the production desktop and window material", async ({ page }) => {
	const media = await page.context().newCDPSession(page);
	await setTransparency(media, "no-preference");
	await page.goto("/");
	const productionChrome = await chrome(page.locator(".desktop-dock"));
	const win = page.locator(".window-about");
	// The frame is a light frost (1.6 × the glass blur) under the soda-lime rim's 24% tint.
	await expect(win).toHaveCSS("backdrop-filter", "blur(8px) saturate(1.5)", { pseudo: "before" });
	await expect(win).toHaveCSS("background-image", / \/ 0\.24\).* \/ 0\.24\)/, { pseudo: "before" });
	await expect(win).toHaveCSS("clip-path", /shape\(evenodd/, { pseudo: "before" });
	await expect(win).toHaveCSS("background-image", /radial-gradient\(circle/, { pseudo: "after" });
	await expect(win).not.toHaveCSS("box-shadow", /inset/);
	await expect(win).toHaveCSS("border-top-width", "0px", { pseudo: "after" });
	await expect(win).toHaveCSS("box-shadow", "none", { pseudo: "after" });
	for (const side of ["day", "night"]) {
		await expect(win).toHaveCSS(`--glass-${side}-opacity`, "50%");
		await expect(page.locator(".desktop-dock")).toHaveCSS(
			`--${side}-surface`,
			await win.evaluate(
				(el, side) => getComputedStyle(el).getPropertyValue(`--${side}-surface`),
				side,
			),
		);
	}
	const content = win.locator(".window-content");
	await expect(content).toHaveCSS("backdrop-filter", "blur(20px) saturate(1.5)");
	await expect(content).toHaveCSS("border-radius", "16px");
	await expect(content).toHaveCSS("box-shadow", /0px 0\.9px 2\.7px -0\.3px inset/);
	await expect(content).toHaveCSS("margin", "4px 12px 12px");

	const labPath = "/?lab=true";
	await page.goto(labPath);
	const lab = page.getByRole("region", { name: "About me", exact: true });
	expect(await chrome(page.locator(".world-bar .desktop-dock"))).toEqual(productionChrome);
	await expect(lab).toBeVisible();
	await expect(page.locator("#desktop [data-window]")).toHaveCount(1);
	await expect(page.locator("#chrome-review-template, .chrome-review")).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Open Design lab" })).toHaveCount(0);
	await expect(lab.locator(".window-content")).toHaveCSS("margin", "4px 12px 12px");
	await expect(lab.locator(".window-content")).toHaveCSS(
		"background-image",
		/ \/ 0\.85\).* \/ 0\.85\)/,
	);
	await expect(lab).toHaveCSS("backdrop-filter", "blur(8px) saturate(1.5)", { pseudo: "before" });
	await expect(lab.locator(".window-content")).toHaveCSS(
		"backdrop-filter",
		"blur(20px) saturate(1.5)",
	);
	await setTransparency(media, "reduce");
	await expect(lab).toHaveCSS("--glass-day-opacity", "100%");
	await expect(lab).toHaveCSS("backdrop-filter", "blur(0px) saturate(1.5)", { pseudo: "before" });
	await expect(lab.locator(".window-content")).toHaveCSS(
		"backdrop-filter",
		"blur(0px) saturate(1.5)",
	);
	await page.locator('.world-bar .desktop-dock [data-open="/blog/"]').click();
	await expect(page.locator(".window-writing")).toBeVisible();
	await expect(page).toHaveURL("/blog/?lab=true");
	await page.goBack();
	await expect(page).toHaveURL(labPath);
	await expect(lab).toHaveCSS("--glass-night-opacity", "100%");
});

test("Blog and article share the reading tint, the article frosts deeper, and both respect reduced transparency", async ({
	page,
}) => {
	const media = await page.context().newCDPSession(page);
	await setTransparency(media, "no-preference");
	await page.goto("/blog/");
	await expect(page.locator("html")).toHaveClass(/desktop-ready/);
	await page.getByRole("link", { name: "The Craft Still Lives" }).click();
	const blog = page.locator(".window-writing .window-content");
	const article = page.locator(".window-article .window-content");
	for (const pane of [blog, article]) {
		await expect(pane).toHaveCSS("background-image", / \/ 0\.85\).* \/ 0\.85\)/);
	}
	await expect(blog).toHaveCSS("backdrop-filter", "blur(20px) saturate(1.5)");
	// The article's own frost (10 × --glass-blur) turns a window behind it into tint.
	await expect(article).toHaveCSS("backdrop-filter", "blur(50px) saturate(1.5)");

	await page.getByRole("button", { name: "Night tone", exact: true }).click();
	await page.locator(".frosted-glass").evaluate((world) => {
		world.style.setProperty("--window-content-opacity", "72%");
		world.style.setProperty("--window-content-blur", "12px");
	});
	for (const pane of [blog, article]) {
		await expect(pane).toHaveCSS("background-image", / \/ 0\.72\).* \/ 0\.72\)/);
	}
	await expect(blog).toHaveCSS("backdrop-filter", "blur(12px) saturate(1.5)");
	await expect(article).toHaveCSS("backdrop-filter", "blur(50px) saturate(1.5)");
	const frame = page.locator(".window-writing");
	await expect(frame).toHaveCSS("background-image", / \/ 0\.24\).* \/ 0\.24\)/, {
		pseudo: "before",
	});
	await expect(frame).toHaveCSS("backdrop-filter", "blur(8px) saturate(1.5)", { pseudo: "before" });
	const header = page.locator(".world-bar");
	await expect(header).toHaveCSS("background-image", / \/ 0\.5\).* \/ 0\.5\)/);
	await expect(header).toHaveCSS("backdrop-filter", "blur(5px) saturate(1.25)");

	await setTransparency(media, "reduce");
	for (const pane of [blog, article]) {
		await expect(pane).toHaveCSS(
			"background-image",
			/color\(srgb [\d. ]+\).*color\(srgb [\d. ]+\)/,
		);
		await expect(pane).toHaveCSS("backdrop-filter", "blur(0px) saturate(1.5)");
	}
});

const hash = async (canvas: Locator) =>
	createHash("sha256")
		.update(await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL()))
		.digest("hex");

test("the untouched lab shows the main desktop wallpaper across viewport sizes", async ({
	page,
	context,
}) => {
	const lab = await context.newPage();
	await page.goto("/blog/");
	await lab.goto("/?lab=true");
	await expect(lab.locator(".lab-reopen")).toHaveCount(0);
	const desktopArt = page.locator(".desktop-wallpaper");
	const labArt = lab.locator(".desktop-wallpaper");
	for (const size of [
		{ width: 1280, height: 800 },
		{ width: 390, height: 844 },
	]) {
		await Promise.all([page.setViewportSize(size), lab.setViewportSize(size)]);
		for (const canvas of [desktopArt, labArt]) {
			await expect(canvas).toHaveAttribute("width", String(size.width));
		}
		expect(await hash(desktopArt)).toBe(await hash(labArt));
	}
});

test("Phosphor Duotone follows each app from the dock into its window", async ({ page }) => {
	await page.goto("/");
	// The Blog app keeps its original window class.
	for (const [id, windowClass] of [
		["about", "window-about"],
		["blog", "window-writing"],
		["experiments", "window-experiments"],
	]) {
		const button = page.locator(`.world-bar .desktop-dock [data-app="${id}"]`);
		const title = (await button.locator(".dock-label").textContent())?.trim();
		if (!title) {
			throw new Error("Dock app needs a visible label");
		}
		const icon = button.locator(".app-glyph");
		await expect(icon).toHaveCSS("mask-image", /\/icons\/phosphor\/[^/]+-duotone\./);
		const mask = await icon.evaluate((el) => getComputedStyle(el).maskImage);
		await button.click();
		const win = page.locator(`.${windowClass}`);
		await expect(win).toHaveAccessibleName(title);
		await expect(win.locator("[data-drag] > .app-glyph")).toHaveCSS("mask-image", mask);
	}
});

for (const width of [390, 1440]) {
	test(`lab mode follows app navigation at ${width}px and requires an explicit flag`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 });
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/blog/?lab=true");
		const html = page.locator("html");
		await expect(html).toHaveAttribute("data-lab", "");
		await page.getByRole("link", { name: "The Craft Still Lives" }).click();
		const article = "/blog/the-craft-still-lives/";
		await expect(page).toHaveURL(`${article}?lab=true`);
		await page.reload();
		await expect(html).toHaveAttribute("data-lab", "");
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
			"href",
			`https://joq.dev${article}`,
		);
		await page.goBack();
		await expect(page).toHaveURL("/blog/?lab=true");
		await page.goto("/blog/?lab=false");
		await expect(html).not.toHaveAttribute("data-lab");
		await page.goto("/blog/");
		await expect(html).not.toHaveAttribute("data-lab");
	});
}

for (const width of [390, 1440]) {
	test(`native scrollbar follows the site theme at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 420 });
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/about/");
		const mobile = width === 390;
		await expect(page.locator("html")).toHaveClass(mobile ? /mobile-ready/ : /desktop-ready/);
		const owner = page.locator(mobile ? "html" : ".window-about .window-content");
		// Overlay bars (headless hides scrollbars) already auto-hide, so the thumb stays inked.
		await expect(page.locator("html")).not.toHaveAttribute("data-scrollbars");
		const day = await owner.evaluate((el) => getComputedStyle(el).scrollbarColor);
		if (mobile) {
			await page.getByRole("button", { name: "Menu" }).click();
			await page.getByRole("switch", { name: "Dark theme" }).check();
		} else {
			await setTheme(page, "night");
		}
		await expect(owner).toHaveCSS("color-scheme", "dark");
		await expect(owner).toHaveCSS("scrollbar-color", /rgba\(0, 0, 0, 0\)$/);
		await expect(owner).not.toHaveCSS("scrollbar-color", day);
		await expect(owner).toHaveCSS(
			"scrollbar-width",
			await page.locator("body").evaluate((el) => getComputedStyle(el).scrollbarWidth),
		);
	});
}
