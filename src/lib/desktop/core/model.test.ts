import { describe, expect, it } from "vitest";
import { clampRect, emptyState, reduce, resizeRect } from "./model";
import { createRegistry } from "./registry";

describe("headless desktop", () => {
	const openAll = (...paths: string[]) =>
		paths.reduce((state, path) => reduce(state, { type: "open", path }), emptyState());
	const order = (state: ReturnType<typeof emptyState>) => state.windows.map((w) => w.path);

	it("reopening a resource reuses its window and brings it to the front", () => {
		let state = openAll("/a/", "/b/", "/c/");
		state = reduce(state, { type: "open", path: "/a/" });
		expect(order(state)).toEqual(["/b/", "/c/", "/a/"]);
		expect(state.active).toBe("window-1");
		state = reduce(state, { type: "focus", id: "window-2" });
		expect(order(state)).toEqual(["/c/", "/a/", "/b/"]);
		expect(state.active).toBe("window-2");
	});
	it("focuses the frontmost remaining window on close", () => {
		let state = openAll("/a/", "/b/", "/c/");
		state = reduce(state, { type: "focus", id: "window-1" });
		state = reduce(state, { type: "close", id: "window-1" });
		expect(state.active).toBe("window-3");
		state = reduce(state, { type: "close", id: "window-3" });
		expect(state.active).toBe("window-2");
		state = reduce(state, { type: "close", id: "window-2" });
		expect(state.active).toBeNull();
	});
	it("preserves restore geometry and leaves history snapshots immutable", () => {
		const original = reduce(emptyState(), { type: "open", path: "/a/" });
		let state = reduce(original, {
			type: "geometry",
			id: "window-1",
			rect: { x: 10, y: 20, width: 400, height: 300 },
		});
		state = reduce(state, { type: "maximize", id: "window-1" });
		state = reduce(state, { type: "maximize", id: "window-1" });
		expect(state.windows[0]?.rect).toEqual({ x: 10, y: 20, width: 400, height: 300 });
		expect(original.windows).toHaveLength(1);
		expect(original.windows[0]?.rect).toBeUndefined();
	});
	it("lets only a change the visitor makes claim a window's geometry", () => {
		const placed = { x: 0, y: 0, width: 400, height: 300 };
		let state = reduce(emptyState(), { type: "open", path: "/a/" });
		state = reduce(state, { type: "geometry", id: "window-1", rect: placed });
		state = reduce(state, { type: "geometry", id: "window-1", rect: placed, custom: true });
		expect(state.windows[0]?.custom).toBeUndefined();
		const moved = { ...placed, x: 15 };
		state = reduce(state, { type: "geometry", id: "window-1", rect: moved, custom: true });
		state = reduce(state, { type: "geometry", id: "window-1", rect: placed });
		expect(state.windows[0]).toMatchObject({ rect: placed, custom: true });
	});
	it("keeps the whole window reachable in small viewports", () => {
		expect(clampRect({ x: 900, y: 800, width: 700, height: 600 }, 320, 200)).toEqual({
			x: 0,
			y: 0,
			width: 320,
			height: 200,
		});
	});
	it("rejects route collisions, duplicate ids and unsafe registry paths", () => {
		const app = {
			id: "a",
			view: "about" as const,
			path: "/a/",
			title: "A",
			description: "A",
			icon: "apps",
		};
		expect(() => createRegistry([app, { ...app, id: "b" }])).toThrow();
		expect(() => createRegistry([app, { ...app, path: "/b/" }])).toThrow();
		expect(() => createRegistry([{ ...app, path: "https://other.test/" }])).toThrow();
	});
});

it("anchors opposite edges at minimum size and desktop boundaries", () => {
	const start = { x: 100, y: 90, width: 400, height: 300 };
	const desktop = { width: 1000, height: 800 };
	expect(resizeRect(start, "nw", [900, 900], desktop)).toEqual({
		x: 210,
		y: 160,
		width: 290,
		height: 230,
	});
	expect(resizeRect(start, "nw", [-900, -900], desktop)).toEqual({
		x: 0,
		y: 0,
		width: 500,
		height: 390,
	});
	expect(resizeRect(start, "se", [900, 900], desktop)).toEqual({
		...start,
		width: 900,
		height: 710,
	});
});
