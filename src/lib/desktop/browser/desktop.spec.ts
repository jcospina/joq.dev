import { test as base, expect, type Page } from "@playwright/test";

const test = base.extend({
	page: async ({ page }, use) => {
		const errors: string[] = [];
		page.on("pageerror", (error) => errors.push(error.message));
		await use(page);
		expect(errors).toEqual([]);
	},
});
const state = (page: Page) => page.evaluate(() => window.fixture.api.getState());
async function open(page: Page, index = 0) {
	await page.evaluate((index) => window.fixture.api.open(`/mock-${index}/`), index);
	await expect(page.locator("[data-instance].active h2")).toHaveText("Mock resource");
}
test.beforeEach(async ({ page }) => {
	await page.goto("/");
	await page.waitForFunction(() => !!window.fixture);
});

test("a dragged window follows the pointer, commits once on release, and stops when the pointer is cancelled", async ({
	page,
}) => {
	await open(page);
	const handle = page.locator("[data-instance].active [data-drag]");
	const node = page.locator("[data-instance].active");
	const position = async () => {
		const box = await node.boundingBox();
		return box && { x: box.x, y: box.y };
	};
	const box = await handle.boundingBox();
	const start = await position();
	const before = (await state(page)).windows[0]?.rect;
	if (!box || !start || !before) {
		throw new Error("Expected a visible window with geometry");
	}
	await page.mouse.move(box.x + 100, box.y + 20);
	await page.mouse.down();
	await page.mouse.move(box.x + 150, box.y + 40);
	await expect.poll(position).toEqual({ x: start.x + 50, y: start.y + 20 });
	expect((await state(page)).windows[0]?.rect).toEqual(before);
	await page.mouse.up();
	const committed = { ...before, x: before.x + 50, y: before.y + 20 };
	expect((await state(page)).windows[0]?.rect).toEqual(committed);
	await expect.poll(position).toEqual({ x: start.x + 50, y: start.y + 20 });

	await page.mouse.move(box.x + 150, box.y + 40);
	await page.mouse.down();
	await page.mouse.move(box.x + 170, box.y + 50);
	await expect.poll(position).toEqual({ x: start.x + 70, y: start.y + 30 });
	await handle.dispatchEvent("pointercancel");
	await page.mouse.move(box.x + 230, box.y + 80);
	await page.mouse.up();
	await expect.poll(position).toEqual({ x: start.x + 70, y: start.y + 30 });
	expect((await state(page)).windows[0]?.rect).toEqual({
		...committed,
		x: before.x + 70,
		y: before.y + 30,
	});
});

test("pointer resizing commits geometry and keyboard controls move and resize", async ({
	page,
}) => {
	await open(page);
	const resize = page.locator("[data-instance].active [data-resize]");
	const box = await resize.boundingBox();
	if (!box) {
		throw new Error("Expected visible resize handle");
	}
	const before = (await state(page)).windows[0]?.rect;
	if (!before) {
		throw new Error("Expected window geometry");
	}
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 40);
	await page.mouse.up();
	expect((await state(page)).windows[0]?.rect).toEqual({
		...before,
		width: before.width + 60,
		height: before.height + 40,
	});
	await page.locator("[data-drag]").press("ArrowRight");
	expect((await state(page)).windows[0]?.rect?.x).toBe(before.x + 15);
	await resize.press("ArrowRight");
	expect((await state(page)).windows[0]?.rect?.width).toBe(before.width + 75);
});

test("selecting the active task keeps it visible and maximizing preserves reachable geometry", async ({
	page,
}) => {
	await open(page);
	await page.locator("[data-task]").click();
	await expect(page.locator("[data-instance]")).toBeVisible();
	expect(await page.evaluate(() => window.fixture.stats.loads)).toBe(1);
	await page.locator("[data-maximize]").click();
	await page.setViewportSize({ width: 320, height: 480 });
	await page.locator("[data-maximize]").click();
	await expect
		.poll(async () => {
			const b = await page.locator("[data-instance]").boundingBox();
			return b !== null && b.x >= 0 && b.y >= 0 && b.x + b.width <= 320 && b.y + b.height <= 400;
		})
		.toBe(true);
});

test("repeated 20-window lifecycles release mounted effects and detached window trees", async ({
	page,
}) => {
	for (let cycle = 0; cycle < 3; cycle++) {
		await page.evaluate(() => {
			for (let i = 0; i < 20; i++) {
				window.fixture.api.open(`/mock-${i}/`);
			}
		});
		await expect(page.locator("[data-instance]")).toHaveCount(20);
		await page.evaluate(() => {
			const api = window.fixture.api;
			for (const win of api.getState().windows) {
				api.dispatch({ type: "close", id: win.id });
			}
		});
		await expect(page.locator("[data-instance], [data-task]")).toHaveCount(0);
	}
	expect(await page.evaluate(() => window.fixture.stats)).toMatchObject({
		loads: 60,
		mounts: 60,
		cleanups: 60,
	});
	// Detached layout trees can survive until the next rendering update. Measure
	// after that boundary, keeping the zero-retained-window assertion unchanged.
	await page.evaluate(afterPaint);
	const cdp = await page.context().newCDPSession(page);
	await cdp.send("HeapProfiler.collectGarbage");
	const detached = await cdp.send("DOM.getDetachedDomNodes");
	expect(
		detached.detachedNodes.filter((n) => n.treeNode.attributes?.includes("data-instance")),
	).toHaveLength(0);
	await cdp.detach();
	await open(page);
	await page.evaluate(() => {
		window.fixture.api.destroy();
		window.fixture.api.destroy();
		window.fixture.api.open("/mock-1/");
	});
	await expect(page.locator("[data-instance], [data-task]")).toHaveCount(0);
	expect(await page.evaluate(() => window.fixture.stats.cleanups)).toBe(61);
});

function afterPaint() {
	return new Promise<void>((resolve) => {
		const afterFirstFrame = () => requestAnimationFrame(() => resolve());
		requestAnimationFrame(afterFirstFrame);
	});
}
