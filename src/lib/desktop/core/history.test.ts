import { describe, expect, it } from "vitest";
import { readSnapshot } from "./history";
import { emptyState, reduce } from "./model";

const hasPath = (path: string) => path === "/a/" || path === "/b/";
describe("workspace history", () => {
	it("round trips multiple windows and their geometry settings", () => {
		let state = reduce(emptyState(), { type: "open", path: "/a/" });
		state = reduce(state, { type: "open", path: "/b/" });
		state = reduce(state, { type: "maximize", id: "window-1" });
		const rect = { x: 10, y: 20, width: 400, height: 300 };
		state = reduce(state, { type: "geometry", id: "window-1", rect });
		state = reduce(state, { type: "geometry", id: "window-2", rect, custom: true });
		expect(readSnapshot(JSON.parse(JSON.stringify(state)), hasPath)).toEqual(state);
	});
	it("ignores malformed or stale deployment snapshots", () => {
		const state = reduce(emptyState(), { type: "open", path: "/a/" });
		for (const invalid of [
			null,
			{},
			{ ...state, active: "gone" },
			{ ...state, windows: [...state.windows, ...state.windows] },
			{ ...state, sequence: 0 },
			{
				...state,
				sequence: 2,
				windows: [...state.windows, { ...state.windows[0], id: "window-2" }],
			},
			{ ...state, windows: [{ ...state.windows[0], path: "/uninstalled/" }] },
			{
				...state,
				windows: [{ ...state.windows[0], rect: { x: NaN, y: 0, width: 300, height: 200 } }],
			},
		]) {
			expect(readSnapshot(invalid, hasPath)).toBeUndefined();
		}
	});
	it("opens legacy minimized windows and keeps the focused window in front", () => {
		const legacy = {
			sequence: 2,
			active: "window-1",
			windows: [
				{ id: "window-1", path: "/a/", maximized: false, minimized: false },
				{ id: "window-2", path: "/b/", maximized: true, minimized: true },
			],
		};
		const restored = readSnapshot(legacy, hasPath);
		expect(restored?.windows.map((win) => win.id)).toEqual(["window-2", "window-1"]);
		expect(restored?.windows[0]).not.toHaveProperty("minimized");
		expect(restored?.active).toBe("window-1");
		expect(readSnapshot({ ...legacy, active: null }, hasPath)?.active).toBe("window-2");
	});
});
