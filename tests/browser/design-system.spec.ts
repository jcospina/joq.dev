import { expect, test } from "@playwright/test";

test("Frosted Glass is the default without study assets", async ({ page }) => {
	const requests: string[] = [];
	page.on("request", (request) => requests.push(request.url()));
	await page.setViewportSize({ width: 1280, height: 720 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	const session = await page.context().newCDPSession(page);
	await session.send("Emulation.setEmulatedMedia", {
		features: [
			{ name: "prefers-reduced-motion", value: "reduce" },
			{ name: "prefers-reduced-transparency", value: "no-preference" },
		],
	});
	await page.goto("/?study=21");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	await expect(page.locator("[data-desktop-variant],#desktop-study-controls")).toHaveCount(0);
	await expect(page.locator(".about-copy h1")).toHaveCSS("font-family", /Sora/);
	await expect(page.locator(".about-copy p")).toHaveCSS("font-family", /Open Sans/);
	await expect(page.locator(".dock-label").first()).toHaveCSS("font-family", /Open Sans/);
	await expect(page.locator(".window-about")).toHaveCSS("border-radius", "18px");
	const header = page.locator(".window-about [data-drag]");
	await expect(header).toHaveCSS("height", "36px");
	await expect(header).toHaveCSS("height", "2px", { pseudo: "before" });
	await expect(page.locator(".window-about .window-content")).toHaveCSS("margin", "2px 12px 12px");
	const wallpaper = page.locator(".desktop-wallpaper");
	await expect(wallpaper).toHaveAttribute("height", "720");
	expect(await wallpaper.boundingBox()).toEqual({ x: 0, y: 0, width: 1280, height: 720 });
	for (const bar of [page.locator(".world-bar"), page.locator(".desktop-dock")]) {
		await expect(bar).toHaveCSS("backdrop-filter", "blur(5px) saturate(1.25)");
	}
	await page.locator('[data-app="writing"]').click();
	await page.mouse.move(900, 100);
	await page.screenshot({ path: "test-results/production.png" });
	expect(requests.some((url) => url.includes("desktop-lab"))).toBe(false);
	for (const label of await page.locator(".dock-label:visible").all()) {
		expect(
			await label.evaluate((el) => {
				const text = el.querySelector("[data-lit-ink]")?.getBoundingClientRect();
				const target = el.closest("button")?.getBoundingClientRect();
				return !!text && !!target && text.left >= target.left && text.right <= target.right;
			}),
		).toBe(true);
	}
});

test("design tokens update live and light remains aligned with inset content", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	const session = await page.context().newCDPSession(page);
	await session.send("Emulation.setEmulatedMedia", {
		features: [
			{ name: "prefers-reduced-motion", value: "reduce" },
			{ name: "prefers-reduced-transparency", value: "no-preference" },
		],
	});
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	await page.locator(".frosted-glass").evaluate((el) => {
		const world = el as HTMLElement;
		for (const [name, value] of Object.entries({
			"glass-blur": "4px",
			"glass-day-opacity": "85%",
			"window-radius": "24px",
			"window-header-height": "72px",
			"content-gutter": "23px",
			"dock-app-height": "64px",
			"icon-about": "none",
		})) {
			world.style.setProperty(`--${name}`, value);
		}
	});
	const win = page.locator(".window-about");
	await expect(win).toHaveCSS("border-radius", "24px");
	await expect(win).toHaveCSS("backdrop-filter", "blur(4px) saturate(1.5)", { pseudo: "before" });
	await expect(win.locator(".window-content")).toHaveCSS(
		"backdrop-filter",
		"blur(16px) saturate(1.5)",
	);
	for (const bar of [page.locator(".world-bar"), page.locator(".desktop-dock")]) {
		await expect(bar).toHaveCSS("backdrop-filter", "blur(4px) saturate(1.25)");
	}
	await expect(page.locator(".dock-app").first()).toHaveCSS("height", "64px");
	await expect(page.locator('[data-app="about"] .app-glyph')).toHaveCSS("mask-image", "none");
	await page.locator("#daylight").fill("54");
	await expect
		.poll(() =>
			page.locator(".window-about .window-content").evaluate((el) => {
				const worldElement = document.querySelector(".world");
				if (!worldElement) {
					throw new Error("Missing desktop");
				}
				const rect = el.getBoundingClientRect(),
					world = worldElement.getBoundingClientRect(),
					s = getComputedStyle(el);
				return (
					Math.abs(parseFloat(s.getPropertyValue("--lit-y")) - (world.top - 60 - rect.top)) +
					Math.abs(parseFloat(s.getPropertyValue("--lit-x")) - (world.left - 60 - rect.left))
				);
			}),
		)
		.toBeLessThan(1);
	await expect(page.locator("#daylight")).toHaveValue("54");
	await page.screenshot({ path: "test-results/configurable-light.png" });
	const maximize = win.locator("[data-maximize]");
	await maximize.click();
	await expect(win).toHaveCSS("border-radius", "0px");
	await expect(win).toHaveCSS("border-width", "0px");
	await expect(win).toHaveCSS("box-shadow", "none");
	expect(await win.boundingBox()).toEqual(await page.locator(".world").boundingBox());
	await maximize.click();
	await expect(win).toHaveCSS("border-radius", "24px");
});

test("narrow desktop window geometry follows the theme and long titles leave controls reachable", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1100, height: 700 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	const win = page.locator(".window-about");
	await expect(win).toHaveCSS("width", "470px");
	await page.setViewportSize({ width: 1025, height: 700 });
	await win.locator("h2").evaluate((heading) => {
		heading.textContent =
			"What I learned from building a headless desktop with Astro and TypeScript";
	});
	await win.evaluate((node) => {
		node.style.width = "var(--window-min-width)";
	});
	const header = win.locator("[data-drag]");
	const handleRight = await header.evaluate((node) => {
		const frame = node.getBoundingClientRect();
		return frame.left + (frame.width + parseFloat(getComputedStyle(node, "::before").width)) / 2;
	});
	const icon = await header.locator(":scope > .app-glyph").boundingBox();
	expect(icon?.x).toBeGreaterThan(handleRight);
	const close = win.locator("[data-close]");
	await expect(close).toBeInViewport({ ratio: 1 });
	await close.click();
	await expect(win).toHaveCount(0);
});
