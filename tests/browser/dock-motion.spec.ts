import { expect, test } from "@playwright/test";
import { selectionSlide } from "../../src/components/controls/single-select";

test("the selection ring reverses from its visible position", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/");
	const dock = page.getByRole("navigation", { name: "Dock" });
	await expect(dock.locator('[data-app="about"]')).toHaveAttribute("aria-current", "true");
	const result = await dock.evaluate(async (el) => {
		const about = el.querySelector<HTMLButtonElement>('[data-app="about"]');
		const blog = el.querySelector<HTMLButtonElement>('[data-app="writing"]');
		if (!about || !blog) {
			throw new Error("Expected two dock apps");
		}
		const aboutFace = about.querySelector<HTMLElement>("[data-choice-face]");
		const blogFace = blog.querySelector<HTMLElement>("[data-choice-face]");
		if (!aboutFace || !blogFace) {
			throw new Error("Missing dock ring");
		}
		blog.click();
		await new Promise(requestAnimationFrame);
		const slide = blogFace.getAnimations()[0];
		if (!slide) {
			throw new Error("Ring did not slide");
		}
		slide.pause();
		slide.currentTime = Number(slide.effect?.getTiming().duration) / 2;
		const midway = blogFace.getBoundingClientRect().left;
		about.click();
		// The desktop synchronizes the dock through its task observer.
		await Promise.resolve();
		const reverse = aboutFace.getAnimations()[0];
		if (!reverse) {
			throw new Error("Ring did not reverse");
		}
		reverse.pause();
		reverse.currentTime = 0;
		return {
			duration: slide.effect?.getTiming().duration,
			midway,
			restart: aboutFace.getBoundingClientRect().left,
			start: about.getBoundingClientRect().left,
			end: blog.getBoundingClientRect().left,
		};
	});
	expect(result.duration).toBe(selectionSlide.duration);
	expect(result.midway).toBeGreaterThan(Math.min(result.start, result.end));
	expect(result.midway).toBeLessThan(Math.max(result.start, result.end));
	expect(result.restart).toBeCloseTo(result.midway, 1);
});

test("reduced motion switches apps immediately on the lab desktop", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/?lab=true");
	const dock = page.getByRole("navigation", { name: "Dock" });
	await expect(dock.getByRole("button").first()).toHaveCSS("height", "32px");
	await dock.locator('[data-app="about"]').click();
	await expect(dock.locator('[data-app="about"]')).toHaveAttribute("aria-current", "true");
	await dock.locator('[data-app="writing"]').press("Enter");
	await expect(dock.locator('[data-app="writing"]')).toHaveAttribute("aria-current", "true");
	expect(await dock.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
});

test("the labeled desktop dock uses 32px targets and the reader’s selection ring", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	const dock = page.getByRole("navigation", { name: "Dock" });
	const about = dock.locator('[data-app="about"]');
	const blog = dock.locator('[data-app="writing"]');
	await expect(about).toHaveCSS("height", "32px");
	await expect(dock.locator("[data-choice-label]:visible")).toHaveCount(
		await dock.getByRole("button").count(),
	);
	await about.focus();
	await about.press("ArrowRight");
	await expect(blog).toBeFocused();
	await blog.press("Enter");
	await expect(blog).toHaveAttribute("aria-current", "true");
	const ring = await blog
		.locator("[data-choice-face]")
		.evaluate((el) => getComputedStyle(el).boxShadow);
	await page.getByRole("link", { name: "Reading the Moon in shadow" }).click();
	const paper = page.getByRole("button", { name: "Paper tone" });
	await expect(paper).toHaveCSS("height", "32px");
	await expect(paper.locator("[data-choice-face]")).toHaveCSS("box-shadow", ring);
	await paper.press("End");
	const night = page.getByRole("button", { name: "Night tone" });
	await expect(night).toBeFocused();
	await night.press("Space");
	await expect(night).toHaveAttribute("aria-pressed", "true");
	await expect(page.locator(".window-article.active")).toHaveAttribute("data-tone", "night");
	expect(await night.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
});

test("the reader ring starts at the previous option's position and width", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/blog/reading-the-moon/");
	const group = page.getByRole("toolbar", { name: "Paper tone" });
	await expect(group.getByRole("button", { name: "Paper tone" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	const result = await group.evaluate((el) => {
		const face = () => {
			const selected = el.querySelector<HTMLElement>('[aria-pressed="true"] [data-choice-face]');
			if (!selected) {
				throw new Error("Missing selected ring");
			}
			return selected;
		};
		const before = face().getBoundingClientRect();
		el.querySelector<HTMLButtonElement>('[data-quick-tone="night"]')?.click();
		const slide = face().getAnimations()[0];
		if (!slide) {
			throw new Error("Missing tone animation");
		}
		slide.pause();
		slide.currentTime = 0;
		const start = face().getBoundingClientRect();
		slide.finish();
		const end = face().getBoundingClientRect();
		return {
			before: { x: before.x, width: before.width },
			start: { x: start.x, width: start.width },
			end: end.x,
		};
	});
	expect(result.start.x).toBeCloseTo(result.before.x, 1);
	expect(result.start.width).toBeCloseTo(result.before.width, 1);
	expect(result.end).toBeGreaterThan(result.start.x);
});

test("returning from Experiments slides the ring without shifting the dock", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/?lab=true");
	const dock = page.getByRole("navigation", { name: "Dock" });
	const experiments = dock.locator('[data-app="experiments"]');
	const blog = dock.locator('[data-app="writing"]');
	await experiments.click();
	await expect(experiments).toHaveAttribute("aria-current", "true");
	await experiments.locator("[data-choice-face]").evaluate(async (face) => {
		await Promise.all(face.getAnimations().map((animation) => animation.finished));
	});
	const result = await dock.evaluate(async (el) => {
		const buttons = Array.from(el.querySelectorAll("button"));
		const geometry = () =>
			[el, ...buttons].map((node) => {
				const { x, y, width, height } = node.getBoundingClientRect();
				return { x, y, width, height };
			});
		const from = el.querySelector<HTMLElement>('[data-app="experiments"] [data-choice-face]');
		const target = el.querySelector<HTMLButtonElement>('[data-app="writing"]');
		const face = target?.querySelector<HTMLElement>("[data-choice-face]");
		if (!from || !target || !face) {
			throw new Error("Missing dock options");
		}
		const initial = geometry();
		const before = from.getBoundingClientRect();
		target.click();
		await new Promise(requestAnimationFrame);
		const slide = face.getAnimations()[0];
		if (!slide) {
			throw new Error("Missing return slide");
		}
		slide.pause();
		slide.currentTime = 0;
		const start = face.getBoundingClientRect();
		const frames = [geometry()];
		slide.currentTime = Number(slide.effect?.getTiming().duration) / 2;
		frames.push(geometry());
		slide.finish();
		frames.push(geometry());
		return {
			initial,
			frames,
			startX: start.x,
			beforeX: before.x,
			startWidth: start.width,
			beforeWidth: before.width,
		};
	});
	for (const frame of result.frames) {
		expect(frame).toEqual(result.initial);
	}
	expect(result.startX).toBeCloseTo(result.beforeX, 1);
	expect(result.startWidth).toBeCloseTo(result.beforeWidth, 1);
	await expect(blog).toHaveAttribute("aria-current", "true");
});

test("Soft track keeps app labels visible while the reader’s rounded ring slides", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/blog/reading-the-moon/");
	const dock = page.getByRole("navigation", { name: "Dock" });
	const blog = dock.locator('[data-app="writing"]');
	await expect(blog).toHaveAttribute("aria-current", "true");
	const labels = dock.locator("[data-choice-label]:visible");
	const appNames = ["About me", "Blog", "Experiments"];
	await expect(labels).toHaveText(appNames);
	const paper = page.getByRole("button", { name: "Paper tone" });
	const radius = await paper
		.locator("[data-choice-face]")
		.evaluate((el) => getComputedStyle(el).borderRadius);
	await expect(blog.locator("[data-choice-face]")).toHaveCSS("border-radius", radius);
	const movement = await dock.evaluate(async (el) => {
		const oldFace = el.querySelector('[aria-current="true"] [data-choice-face]');
		const next = el.querySelector<HTMLButtonElement>('[data-app="experiments"]');
		const nextFace = next?.querySelector("[data-choice-face]");
		if (!oldFace || !next || !nextFace) {
			throw new Error("Missing app selector");
		}
		const before = oldFace.getBoundingClientRect();
		next.click();
		await new Promise(requestAnimationFrame);
		const slide = nextFace.getAnimations()[0];
		if (!slide) {
			throw new Error("Missing section change animation");
		}
		slide.pause();
		slide.currentTime = 0;
		const start = nextFace.getBoundingClientRect();
		slide.finish();
		return {
			duration: slide.effect?.getTiming().duration,
			beforeX: before.x,
			startX: start.x,
			beforeWidth: before.width,
			startWidth: start.width,
			endWidth: nextFace.getBoundingClientRect().width,
		};
	});
	expect(movement.duration).toBe(selectionSlide.duration);
	expect(movement.startX).toBeCloseTo(movement.beforeX, 1);
	expect(movement.startWidth).toBeCloseTo(movement.beforeWidth, 1);
	expect(movement.endWidth).toBeGreaterThan(movement.startWidth);
	await expect(labels).toHaveText(appNames);
	await page.keyboard.press("F6");
	await expect(blog).toHaveAttribute("aria-current", "true");
	await expect(blog).toHaveAccessibleDescription(/Reading the Moon in shadow/);
	await expect(dock.locator("[data-choice-label]:visible")).toHaveCount(3);
});
