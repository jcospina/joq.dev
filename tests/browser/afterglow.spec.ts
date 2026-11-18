import { expect, test } from "@playwright/test";

test("real desktop slider, overlapping apps and specimen share the locked material", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (e) => errors.push(e.message));
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	await page.locator('[data-app="writing"]').click();
	await page.locator('[data-app="notes"]').click();
	await page.locator('[data-app="play"]').click();
	await expect(page.locator("[data-window]")).toHaveCount(4);
	for (const v of [0, 10, 25, 40, 50, 60, 75, 90, 100]) {
		await page.locator("#daylight").fill(String(v));
		await expect(page.locator("#daylight")).toHaveValue(String(v));
		await expect(page.locator("#daylight")).toHaveAttribute(
			"aria-valuetext",
			new RegExp(`${v}% toward night`),
		);
		await expect
			.poll(() =>
				page.locator(".window-about").evaluate((el) => {
					const world = document.querySelector(".world")!.getBoundingClientRect(),
						r = el.getBoundingClientRect(),
						s = getComputedStyle(el);
					return (
						Math.abs(parseFloat(s.getPropertyValue("--lit-x")) - (world.left - 60 - r.left)) +
						Math.abs(parseFloat(s.getPropertyValue("--lit-y")) - (world.top - 60 - r.top))
					);
				}),
			)
			.toBeLessThan(1);
	}
	await page.goto("/specimen/");
	await expect(page.locator(".window-specimen")).toBeVisible();
	await expect(page.locator(".window-specimen")).toHaveAttribute("data-client-state", "ready");
	await page.locator("[data-specimen-feedback]").click();
	await expect(page.locator("[data-specimen-status]")).toHaveText(
		"Done. Your action was received.",
	);
	await page.locator(".window-specimen [data-maximize]").click();
	await expect(page.locator(".window-specimen")).toHaveClass(/maximized/);
	expect(
		await page
			.locator(".window-specimen .window-content")
			.evaluate((el) => el.scrollHeight > el.clientHeight),
	).toBe(true);
	await page
		.locator(".window-specimen .window-content")
		.evaluate((el) => (el.scrollTop = el.scrollHeight));
	await expect(page.getByText("Reading specimen 16", { exact: false })).toBeVisible();
	await page.reload();
	await expect(page.locator("#daylight")).toHaveValue("100");
	expect(errors).toEqual([]);
});

test("motion pauses and follows reduced-motion preference", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/");
	await expect(page.locator(".world")).toHaveAttribute("data-motion", "on");
	await page.locator("[data-motion-toggle]").click();
	await expect(page.locator(".world")).toHaveAttribute("data-motion", "paused");
	// The ambient switch freezes the pointer-driven sheen on the glass.
	const sheen = () =>
		page
			.locator(".world")
			.evaluate((el) => el.getAttribute("style")?.match(/--sheen-x:[^;]+/)?.[0]);
	const pausedSheen = await sheen();
	await page.mouse.move(830, 190);
	expect(await sheen()).toBe(pausedSheen);
	await page.locator("[data-motion-toggle]").click();
	await page.mouse.move(920, 250);
	await expect.poll(sheen).not.toBe(pausedSheen);
	await page.locator("[data-motion-toggle]").click();
	await page.reload();
	await expect(page.locator(".world")).toHaveAttribute("data-motion", "paused");
	await page.emulateMedia({ reducedMotion: "reduce" });
	await expect(page.locator("[data-motion-toggle]")).toBeDisabled();
	expect(
		await page.locator(".world").evaluate((el) => getComputedStyle(el, "::before").animationName),
	).toBe("none");
});

test("mobile keeps slider, dock and long reading usable at both endpoints", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	for (const v of ["0", "100"]) {
		await page.locator("#daylight").fill(v);
		await expect(page.locator("#daylight")).toBeInViewport();
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
		await expect(page.locator(".about-copy .action")).toBeInViewport();
	}
	await page.locator('[data-app="writing"]').click();
	await page.locator("[data-read]").click();
	await expect(page.locator("[data-reading-sample]")).toBeVisible();
	await page.locator(".window-writing [data-maximize]").click();
	await expect(page.locator(".window-writing")).toHaveClass(/maximized/);
	for (const button of await page.locator(".dock-app").all()) await expect(button).toBeInViewport();
});

test("closing a window makes it inert during its retreat animation", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/specimen/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");

	const specimen = page.locator(".window-specimen");
	const retreat = await specimen.evaluate((node) => {
		node.querySelector<HTMLElement>("[data-close]")?.click();
		const effect = node.getAnimations()[0]?.effect as KeyframeEffect;
		return {
			inert: node.hasAttribute("inert"),
			duration: effect.getTiming().duration,
			end: effect.getKeyframes().at(-1)?.transform,
		};
	});
	expect(retreat).toEqual({ inert: true, duration: 150, end: "scale(0.8)" });
	await expect(specimen).toHaveCount(0);
});

test("Soft Buoyancy uses the locked hover and press distances and respects reduced motion", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/");
	const control = page.locator('[data-app="notes"]');
	await control.hover();
	await expect(control).toHaveCSS("translate", "0px -4px");
	await expect(control).toHaveCSS("scale", "1.03");
	await page.mouse.down();
	await expect(control).toHaveCSS("translate", "0px 3px");
	await expect(control).toHaveCSS("scale", "0.9");
	await page.mouse.up();
	await page.emulateMedia({ reducedMotion: "reduce" });
	await expect(control).toHaveCSS("translate", "none");
	await expect(control).toHaveCSS("scale", "none");
});
