import assert from "node:assert/strict";
import { expect, type Locator, type Page, test } from "@playwright/test";
import type { Point } from "../../src/site/geometry";
import { paintBoundaryThrough, paintLight, setTheme } from "./light";

// The night boundary crosses every painted face where it crosses the pane behind it. Each test parks
// the boundary on a point of one face and reads screen pixels a few pixels to either side of it.

test.beforeEach(async ({ page }) => {
	const media = await page.context().newCDPSession(page);
	await media.send("Emulation.setEmulatedMedia", {
		features: [
			{ name: "prefers-reduced-motion", value: "reduce" },
			{ name: "prefers-reduced-transparency", value: "no-preference" },
		],
	});
});

/** Holds the theme switch's light where its boundary crosses `point`, and returns the points `reach`
 *  pixels inside and outside the night field along the ray from the light's origin. */
async function straddle(page: Page, point: Point, reach: number) {
	await paintBoundaryThrough(page, point);
	return page.evaluate(
		({ x, y, reach }) => {
			const world = document.querySelector<HTMLElement>(".world");
			if (!world) {
				throw new Error("Missing desktop world");
			}
			const area = world.getBoundingClientRect();
			const offset = Number.parseFloat(world.style.getPropertyValue("--light-origin"));
			const radius = Number.parseFloat(world.style.getPropertyValue("--night-radius"));
			const ox = area.left + offset,
				oy = area.top + offset;
			const distance = Math.hypot(x - ox, y - oy);
			const ux = (x - ox) / distance,
				uy = (y - oy) / distance;
			const at = (r: number) => ({ x: ox + ux * r, y: oy + uy * r });
			return { inside: at(radius - reach), outside: at(radius + reach) };
		},
		{ ...point, reach },
	);
}

/** RGB of the screen at each viewport point. */
async function pixels(page: Page, points: Point[]) {
	const shot = await page.screenshot();
	return page.evaluate(
		async ({ base64, points }) => {
			const source = await fetch(`data:image/png;base64,${base64}`);
			const bitmap = await createImageBitmap(await source.blob());
			const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
			const context = canvas.getContext("2d");
			if (!context) {
				throw new Error("Missing screenshot canvas");
			}
			context.drawImage(bitmap, 0, 0);
			const scale = bitmap.width / innerWidth;
			return points.map(({ x, y }) => {
				const [r, g, b] = context.getImageData(
					Math.round(x * scale),
					Math.round(y * scale),
					1,
					1,
				).data;
				return { r: r ?? 0, g: g ?? 0, b: b ?? 0 };
			});
		},
		{ base64: shot.toString("base64"), points },
	);
}

/** The brightest green channel in an element's screenshot: its lightest glyph or face. */
async function brightest(locator: Locator) {
	const shot = await locator.screenshot();
	return locator.page().evaluate(async (base64) => {
		const source = await fetch(`data:image/png;base64,${base64}`);
		const bitmap = await createImageBitmap(await source.blob());
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		const context = canvas.getContext("2d");
		if (!context) {
			throw new Error("Missing screenshot canvas");
		}
		context.drawImage(bitmap, 0, 0);
		const data = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
		let max = 0;
		for (let i = 1; i < data.length; i += 4) {
			max = Math.max(max, data[i] ?? 0);
		}
		return max;
	}, shot.toString("base64"));
}

test("a tilted About photo dims its paper along the same night boundary as the pane", async ({
	page,
}) => {
	await page.goto("/about/");
	await expect(page.locator("html")).toHaveClass(/desktop-ready/);
	const portrait = page.locator(".window-about .about-portrait");
	await expect(portrait).toHaveCSS("rotate", "4deg");
	// The middle of the paper's left border, beside the photo, turned with the frame.
	const margin = await portrait.evaluate((snap: HTMLElement) => {
		const rect = snap.getBoundingClientRect();
		const css = getComputedStyle(snap);
		const tilt = (Number.parseFloat(css.rotate) * Math.PI) / 180;
		const local = -snap.offsetWidth / 2 + Number.parseFloat(css.paddingLeft) / 2;
		return {
			x: rect.left + rect.width / 2 + local * Math.cos(tilt),
			y: rect.top + rect.height / 2 + local * Math.sin(tilt),
		};
	});
	const { inside, outside } = await straddle(page, margin, 2);
	const [night, day] = await pixels(page, [inside, outside]);
	assert.ok(night && day);
	// Day paper is white; night paper is a dimmed cream, split on the boundary itself.
	expect(day.g).toBeGreaterThan(245);
	expect(day.g - night.g).toBeGreaterThan(20);
});

/** Scrolls the reader's article to `top` over a few frames, like a short wheel scroll. */
async function scrollArticle(page: Page, top: number) {
	await page.locator(".window-article .article-scroll").evaluate(async (el, to) => {
		const from = el.scrollTop;
		for (let i = 1; i <= 12; i++) {
			el.scrollTop = from + ((to - from) * i) / 12;
			await new Promise((resolve) => requestAnimationFrame(resolve));
		}
	}, top);
}

/** The visible part of the article's text column. */
async function textColumn(page: Page) {
	await page.mouse.move(5, 450);
	await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)));
	const clip = await page.evaluate(() => {
		const pane = document.querySelector(".window-article .article-scroll")?.getBoundingClientRect();
		const text = document.querySelector(".window-article .article-body")?.getBoundingClientRect();
		if (!pane || !text) {
			throw new Error("Missing article");
		}
		return { x: text.left, y: pane.top, width: text.width, height: pane.height };
	});
	return page.screenshot({ clip });
}

/**
 * Relights every upright lit element in place from scratch: its exact light origin, and the plain ink
 * of the side its whole box lies on, or none when the boundary crosses it.
 */
async function relightInPlace(page: Page) {
	await page.evaluate(() => {
		const world = document.querySelector<HTMLElement>(".world");
		if (!world) {
			throw new Error("Missing desktop world");
		}
		const area = world.getBoundingClientRect();
		const offset = Number.parseFloat(world.style.getPropertyValue("--light-origin"));
		const radius = Number.parseFloat(world.style.getPropertyValue("--night-radius"));
		const edge = 0.5 / devicePixelRatio;
		const sideOf = (x: number, y: number, { width, height }: DOMRect) => {
			const near = Math.hypot(Math.max(0, -x, x - width), Math.max(0, -y, y - height));
			const far = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
			if (near >= radius + edge + 1) {
				return "day";
			}
			return far <= radius - edge - 1 ? "night" : undefined;
		};
		const placeSide = (face: HTMLElement, side: string | undefined) => {
			delete face.dataset.litSide;
			if (side) {
				face.dataset.litSide = side;
			}
		};
		const relight = (face: HTMLElement) => {
			const rect = face.getBoundingClientRect();
			if (face.hasAttribute("data-lit-tilt") || !rect.width) {
				return;
			}
			const x = area.left + offset - rect.left,
				y = area.top + offset - rect.top;
			face.style.setProperty("--lit-x", `${x}px`);
			face.style.setProperty("--lit-y", `${y}px`);
			if (face.matches("[data-lit-ink]:not([data-lit-surface],[data-lit-scheme])")) {
				placeSide(face, sideOf(x, y, rect));
			}
		};
		for (const face of world.querySelectorAll<HTMLElement>(
			"[data-lit-ink],[data-lit-surface],[data-lit-scheme]",
		)) {
			relight(face);
		}
	});
}

test("an article scrolls at full day and full night without relighting its text", async ({
	page,
}) => {
	await page.goto("/blog/the-craft-still-lives/");
	await expect(page.locator("html")).toHaveClass(/desktop-ready/);
	for (const end of ["day", "night"] as const) {
		await setTheme(page, end);
		const relit = await page.locator(".window-article .article-scroll").evaluate(async (el) => {
			const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
			const faces = [...el.querySelectorAll<HTMLElement>("[data-lit-ink], [data-lit-scheme]")];
			const origin = (face: HTMLElement) =>
				`${face.style.getPropertyValue("--lit-x")} ${face.style.getPropertyValue("--lit-y")}`;
			await frame();
			const before = faces.map(origin);
			for (const top of [600, 1200, 1800, 600]) {
				el.scrollTop = top;
				await frame();
				await frame();
			}
			return faces.filter((face, i) => origin(face) !== before[i]).length;
		});
		expect(relit).toBe(0);
	}
});

test("text prints plain ink at full day and full night, and only where the boundary crosses it in between", async ({
	page,
}) => {
	await page.goto("/blog/the-craft-still-lives/");
	await expect(page.locator("html")).toHaveClass(/desktop-ready/);
	const paints = () =>
		page.evaluate(() =>
			[...document.querySelectorAll<HTMLElement>(".world [data-lit-ink]")].map((ink) => ({
				clipped: getComputedStyle(ink).backgroundImage.includes("gradient"),
				side: ink.dataset.litSide,
			})),
		);
	for (const end of ["night", "day"] as const) {
		await setTheme(page, end);
		expect((await paints()).filter(({ clipped }) => clipped)).toEqual([]);
	}
	await paintLight(page, 50);
	const dusk = await paints();
	expect(dusk.filter(({ clipped, side }) => clipped && side)).toEqual([]);
	expect(dusk.filter(({ side }) => side).length).toBeGreaterThan(dusk.length / 2);
});

test("text left on one side of the boundary looks the same as text relit in place", async ({
	page,
}) => {
	const paths: (() => Promise<void>)[] = [
		async () => {
			await setTheme(page, "night");
			await scrollArticle(page, 1800);
			await paintLight(page, 55);
		},
		async () => {
			await setTheme(page, "day");
			await scrollArticle(page, 1800);
			await paintLight(page, 55);
		},
		async () => {
			await paintLight(page, 55);
			await scrollArticle(page, 3000);
			await scrollArticle(page, 1800);
		},
		async () => {
			await paintLight(page, 40);
			await scrollArticle(page, 1800);
			await paintLight(page, 55);
		},
	];
	for (const steps of paths) {
		await page.goto("/blog/the-craft-still-lives/");
		await expect(page.locator("html")).toHaveClass(/desktop-ready/);
		await steps();
		const shown = await textColumn(page);
		await relightInPlace(page);
		expect((await textColumn(page)).equals(shown)).toBe(true);
	}
});

test.describe("an article in its compact layout", () => {
	test.use({ viewport: { width: 1100, height: 900 } });

	test.beforeEach(async ({ page }) => {
		await page.goto("/blog/the-craft-still-lives/");
		await expect(page.locator(".window-article")).toHaveAttribute("data-spread", "compact");
	});

	test("code on the night side of a block prints in night ink", async ({ page }) => {
		const pre = page.locator(".window-article .article-body pre").first();
		await pre.scrollIntoViewIfNeeded();
		const token = pre.locator("[data-lit-ink]").first();
		// Park the boundary just past the first token, with the block's centre in daylight.
		const edge = await token.evaluate((ink) => {
			const rect = ink.getBoundingClientRect();
			return { x: rect.right + 24, y: rect.bottom };
		});
		await straddle(page, edge, 0);
		// Night ink is light on the dark film. Day ink there would stay dark and unreadable.
		expect(await brightest(token)).toBeGreaterThan(150);
	});

	test("a code token wider than its block paints to its last glyph", async ({ page }) => {
		const pre = page.locator(".window-article .article-body pre").first();
		const widths = await pre.evaluate(async (block) => {
			const token = document.createElement("span");
			token.textContent = `// ${"a long comment that runs well past the edge of the block ".repeat(3)}`;
			block.querySelector(".line:last-of-type, code")?.append(token);
			// The light controller wraps new text on its next microtask.
			await new Promise((resolve) => requestAnimationFrame(resolve));
			const ink = token.querySelector("[data-lit-ink]");
			if (!ink) {
				throw new Error("The token was not lit");
			}
			const range = document.createRange();
			range.selectNodeContents(ink);
			return {
				block: block.clientWidth,
				box: ink.getBoundingClientRect().width,
				text: range.getBoundingClientRect().width,
			};
		});
		expect(widths.text).toBeGreaterThan(widths.block);
		expect(widths.box).toBeGreaterThanOrEqual(widths.text - 1);
	});
});
