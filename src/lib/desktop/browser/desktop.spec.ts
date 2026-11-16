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
async function action(page: Page, type: "close" | "show-desktop") {
	await page.evaluate((type) => {
		const api = window.fixture.api;
		if (type === "show-desktop") {
			api.dispatch({ type });
		} else {
			const id = api.getState().active;
			if (id === null) throw new Error("Expected an active window");
			api.dispatch({ type, id });
		}
	}, type);
}
test.beforeEach(async ({ page }) => {
	await page.goto("/");
	await page.waitForFunction(() => !!window.fixture);
});

test("opens lazily, reuses windows, focuses and releases mock content on close", async ({
	page,
}) => {
	expect(await page.evaluate(() => window.fixture.stats.loads)).toBe(0);
	const originalURL = page.url();
	await open(page);
	const first = (await state(page)).active;
	await open(page, 1);
	await open(page);
	expect((await state(page)).active).toBe(first);
	await expect(page.locator("[data-instance]")).toHaveCount(2);
	expect(await page.evaluate(() => window.fixture.stats.loads)).toBe(2);
	expect(page.url()).toBe(originalURL);
	await page.locator("[data-instance].active [data-close]").click();
	await expect(page.locator("[data-instance]")).toHaveCount(1);
	expect((await state(page)).active).not.toBe(first);
	expect(await page.evaluate(() => window.fixture.stats.cleanups)).toBe(1);
});

test("dragging paints a transform, commits once on release, and clears cancellation state", async ({
	page,
}) => {
	await open(page);
	const handle = page.locator("[data-instance].active [data-drag]");
	const node = page.locator("[data-instance].active");
	const box = await handle.boundingBox();
	if (!box) throw new Error("Expected visible drag handle");
	const before = (await state(page)).windows[0]?.rect;
	if (!before) throw new Error("Expected window geometry");
	await page.mouse.move(box.x + 100, box.y + 20);
	await page.mouse.down();
	await page.mouse.move(box.x + 150, box.y + 40);
	await expect(node).toHaveCSS("transform", "matrix(1, 0, 0, 1, 50, 20)");
	expect((await state(page)).windows[0].rect).toEqual(before);
	await page.mouse.up();
	expect((await state(page)).windows[0].rect).toEqual({
		...before,
		x: before.x + 50,
		y: before.y + 20,
	});
	await expect(node).toHaveCSS("transform", "none");
	expect(await node.evaluate((n: HTMLElement) => n.style.willChange)).toBe("");
	const moved = await handle.boundingBox();
	if (!moved) throw new Error("Expected visible drag handle after moving");
	await page.mouse.move(moved.x + 100, moved.y + 20);
	await page.mouse.down();
	await page.mouse.move(moved.x + 120, moved.y + 30);
	await handle.dispatchEvent("pointercancel");
	await page.mouse.up();
	await expect(node).toHaveCSS("transform", "none");
	expect(await node.evaluate((n: HTMLElement) => n.style.willChange)).toBe("");
});

test("pointer resizing commits geometry and keyboard controls move and resize", async ({
	page,
}) => {
	await open(page);
	const resize = page.locator("[data-instance].active [data-resize]");
	const box = await resize.boundingBox();
	if (!box) throw new Error("Expected visible resize handle");
	const before = (await state(page)).windows[0]?.rect;
	if (!before) throw new Error("Expected window geometry");
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 40);
	await page.mouse.up();
	expect((await state(page)).windows[0].rect).toEqual({
		...before,
		width: before.width + 60,
		height: before.height + 40,
	});
	await page.locator("[data-drag]").press("ArrowRight");
	expect((await state(page)).windows[0]?.rect?.x).toBe(before.x + 15);
	await resize.press("ArrowRight");
	expect((await state(page)).windows[0]?.rect?.width).toBe(before.width + 75);
});

test("minimize, restore, maximize and show-desktop preserve reachable windows", async ({
	page,
}) => {
	await open(page);
	await page.locator("[data-minimize]").click();
	await expect(page.locator("[data-instance]")).toBeHidden();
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
	await open(page, 1);
	await action(page, "show-desktop");
	await expect(page.locator("[data-instance]:visible")).toHaveCount(0);
	await action(page, "show-desktop");
	await expect(page.locator("[data-instance]:visible")).toHaveCount(2);
});

test("failed mock loads can retry and cancelled loads never resurrect windows", async ({
	page,
}) => {
	await page.evaluate(() => {
		window.fixture.setMode("fail");
		window.fixture.api.open("/mock-0/");
	});
	await expect(page.getByRole("button", { name: "Retry", exact: true })).toBeVisible();
	await page.evaluate(() => window.fixture.setMode("normal"));
	await page.getByRole("button", { name: "Retry", exact: true }).click();
	await expect(page.locator("[data-instance] h2")).toHaveText("Mock resource");
	await action(page, "close");
	await page.evaluate(() => {
		window.fixture.setMode("pending");
		window.fixture.api.open("/mock-1/");
	});
	await action(page, "close");
	await page.evaluate(async () => {
		window.fixture.release();
		await new Promise(requestAnimationFrame);
	});
	expect(await page.evaluate(() => window.fixture.stats.aborted)).toBe(1);
	await expect(page.locator("[data-instance]")).toHaveCount(0);
	expect((await state(page)).windows).toHaveLength(0);
});

test("opt-in browser history restores generic window state", async ({ page }) => {
	await page.goto("/?history");
	await page.waitForFunction(() => !!window.fixture);
	await open(page);
	await open(page, 1);
	await page.goBack();
	await expect
		.poll(async () => (await state(page)).windows.map((w) => w.path))
		.toEqual(["/mock-0/"]);
	await page.goForward();
	await expect
		.poll(async () => (await state(page)).windows.map((w) => w.path))
		.toEqual(["/mock-0/", "/mock-1/"]);
	await expect(page.locator("[data-instance]")).toHaveCount(2);
});

test("repeated 20-window lifecycles release mounted effects and detached window trees", async ({
	page,
}) => {
	for (let cycle = 0; cycle < 3; cycle++) {
		await page.evaluate(() => {
			for (let i = 0; i < 20; i++) window.fixture.api.open(`/mock-${i}/`);
		});
		await expect(page.locator("[data-instance]")).toHaveCount(20);
		await page.evaluate(() => {
			const api = window.fixture.api;
			for (const win of api.getState().windows) api.dispatch({ type: "close", id: win.id });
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
	await page.evaluate(
		() =>
			new Promise<void>((resolve) => {
				requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
			}),
	);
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
