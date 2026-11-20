import { expect, test } from "@playwright/test";

test("the desktop slider lights overlapping apps and restores its value on reload", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (e) => errors.push(e.message));
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	await page.locator('[data-app="writing"]').click();
	await expect(page.locator("[data-window]")).toHaveCount(2);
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
					const surface = document.querySelector(".world");
					if (!surface) {
						throw new Error("Desktop surface is missing");
					}
					const world = surface.getBoundingClientRect();
					const r = el.getBoundingClientRect();
					const s = getComputedStyle(el);
					return (
						Math.abs(parseFloat(s.getPropertyValue("--lit-x")) - (world.left - 60 - r.left)) +
						Math.abs(parseFloat(s.getPropertyValue("--lit-y")) - (world.top - 60 - r.top))
					);
				}),
			)
			.toBeLessThan(1);
	}
	await page.reload();
	await expect(page.locator("#daylight")).toHaveValue("100");
	expect(errors).toEqual([]);
});

test("pointer sheen follows the system motion preference", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	const world = page.locator(".world");
	const sheen = () => world.evaluate((el: HTMLElement) => el.style.getPropertyValue("--sheen-x"));
	await page.mouse.move(830, 190);
	await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
	expect(await sheen()).toBe("");
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.mouse.move(920, 250);
	await expect.poll(sheen).not.toBe("");
});

test("mobile keeps the slider, dock, and Blog usable at both endpoints", async ({ page }) => {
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
	await expect(page.locator(".window-writing .writing-content")).toBeVisible();
	await page.locator(".window-writing [data-maximize]").click();
	await expect(page.locator(".window-writing")).toHaveClass(/maximized/);
	for (const button of await page.locator(".dock-app").all()) {
		await expect(button).toBeInViewport();
	}
});

test("opening a window shows its glass from the first frame", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");

	await page.locator(".world").evaluate((world) => {
		world.addEventListener("windowmotion", () => {
			for (const animation of world.getAnimations({ subtree: true })) {
				if (animation.id === "desktop-window") {
					animation.pause();
					animation.currentTime = 0;
				}
			}
		});
	});
	await page.locator('[data-app="writing"]').click();
	const win = page.locator(".window-writing");
	await expect(win).toHaveCSS("opacity", "1");
	await expect(win.locator(".window-content")).toHaveCSS("background-image", /radial-gradient/);
});

test("closing a window makes it inert during its retreat animation", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/blog/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");

	const win = page.locator(".window-writing");
	const retreat = await win.evaluate((node) => {
		node.querySelector<HTMLElement>("[data-close]")?.click();
		const effect = node.getAnimations()[0]?.effect as KeyframeEffect;
		return {
			inert: node.hasAttribute("inert"),
			duration: effect.getTiming().duration,
			end: effect.getKeyframes().at(-1)?.transform,
		};
	});
	expect(retreat).toEqual({ inert: true, duration: 150, end: "scale(0.8)" });
	await expect(win).toHaveCount(0);
});

test("Dock actions share the window icon depth and respect reduced motion", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/");
	const control = page.locator('[data-app="writing"]');
	const face = control.locator(".action-surface");
	const iconShadow = await page
		.locator(".window-about [data-close] .action-surface")
		.evaluate((el) => getComputedStyle(el).boxShadow);
	await expect(face).toHaveCSS("opacity", "0");
	await control.hover();
	await expect(face).toHaveCSS("opacity", "0.5");
	await expect(face).toHaveCSS("box-shadow", iconShadow);
	await expect(control).toHaveCSS("scale", "none");
	await expect(control).toBeInViewport({ ratio: 0.999 });
	await page.mouse.down();
	await expect(face).toHaveCSS("opacity", "1");
	await expect(face).toHaveCSS("box-shadow", iconShadow);
	await expect(control).toHaveCSS("scale", "none");
	await page.mouse.up();
	await page.emulateMedia({ reducedMotion: "reduce" });
	await expect(control).toHaveCSS("translate", "none");
	await expect(control).toHaveCSS("scale", "none");
});

test("the light field follows a control for its full CSS transition", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/");
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	const control = page.locator('[data-app="writing"]');
	await control.evaluate((el: HTMLElement) => {
		el.style.transition = "translate 350ms linear";
		el.style.translate = "0 -4px";
	});
	await expect(control).toHaveCSS("translate", "0px -4px");
	await expect
		.poll(() =>
			control.evaluate((el) => {
				const world = el.closest(".world");
				if (!world) {
					throw new Error("Desktop surface is missing");
				}
				const origin = parseFloat(getComputedStyle(world).getPropertyValue("--light-origin"));
				const expected =
					world.getBoundingClientRect().top + origin - el.getBoundingClientRect().top;
				const actual = parseFloat(getComputedStyle(el).getPropertyValue("--lit-y"));
				return Math.abs(actual - expected);
			}),
		)
		.toBeLessThan(1);
});
