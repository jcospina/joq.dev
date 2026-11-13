import { describe, expect, it } from "vitest";
import { readSnapshot } from "./history";
import { emptyState, reduce } from "./model";

const hasPath = (path: string) => path === "/a/" || path === "/b/";
describe("workspace history", () => {
	it("round trips multiple windows and minimized states", () => {
		let state = reduce(emptyState(), { type: "open", path: "/a/" });
		state = reduce(state, { type: "open", path: "/b/" });
		state = reduce(state, { type: "minimize", id: "window-1" });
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
		])
			expect(readSnapshot(invalid, hasPath)).toBeUndefined();
	});
	it("show desktop restores only windows that it hid", () => {
		let state = reduce(emptyState(), { type: "open", path: "/a/" });
		state = reduce(state, { type: "open", path: "/b/" });
		state = reduce(state, { type: "minimize", id: "window-1" });
		state = reduce(state, { type: "show-desktop" });
		expect(state.active).toBeNull();
		state = reduce(state, { type: "show-desktop" });
		expect(state.active).toBe("window-2");
		expect(state.windows.find((w) => w.id === "window-1")?.minimized).toBe(true);
	});
});
