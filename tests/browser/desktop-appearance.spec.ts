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
			new RegExp(`\\b${v}%`),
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
		return { inert: node.hasAttribute("inert"), duration: effect.getTiming().duration };
	});
	expect(retreat.inert).toBe(true);
	expect(Number(retreat.duration)).toBeGreaterThan(0);
	await expect(win).toHaveCount(0);
});

test("the dock hover fill matches the selected ring", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	const option = page.locator('[data-app="writing"]');
	const ring = option.locator("[data-choice-face]");
	await expect(ring).toHaveCSS("opacity", "0");
	await option.hover();
	await expect(option).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
	const hoverBounds = await option.boundingBox();
	const hoverRadius = await option.evaluate((el) => getComputedStyle(el).borderRadius);
	await option.click();
	await page.mouse.move(0, 0);
	await expect(ring).toHaveCSS("opacity", "1");
	await expect(ring).toHaveCSS("border-radius", hoverRadius);
	expect(await ring.boundingBox()).toEqual(hoverBounds);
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
