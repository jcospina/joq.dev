import { describe, expect, it } from "vitest";
import { clampRect, emptyState, reduce } from "./model";
import { createRegistry } from "./registry";

describe("headless desktop", () => {
	it("supports arbitrary windows and reuses each resource window", () => {
		let state = emptyState();
		for (let i = 0; i < 1000; i++) state = reduce(state, { type: "open", path: `/app-${i}/` });
		expect(state.windows).toHaveLength(1000);
		state = reduce(state, { type: "open", path: "/app-0/" });
		expect(state.windows).toHaveLength(1000);
		expect(state.active).toBe("window-1");
		state = reduce(state, { type: "open", path: "/app-0/" });
		expect(state.windows).toHaveLength(1000);
		expect(new Set(state.windows.map((w) => w.id)).size).toBe(1000);
	});
	it("restores minimized windows and selects a visible fallback on close", () => {
		let state = reduce(emptyState(), { type: "open", path: "/a/" });
		state = reduce(state, { type: "open", path: "/b/" });
		state = reduce(state, { type: "minimize", id: "window-2" });
		expect(state.active).toBe("window-1");
		state = reduce(state, { type: "open", path: "/b/" });
		expect(state.active).toBe("window-2");
		expect(state.windows.at(-1)?.minimized).toBe(false);
		state = reduce(state, { type: "close", id: "window-2" });
		expect(state.active).toBe("window-1");
		state = reduce(state, { type: "close", id: "window-1" });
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
		expect(state.windows[0].rect).toEqual({ x: 10, y: 20, width: 400, height: 300 });
		expect(original.windows[0].rect).toBeUndefined();
	});
	it("keeps the whole window reachable in small viewports", () => {
		expect(clampRect({ x: 900, y: 800, width: 700, height: 600 }, 320, 200)).toEqual({
			x: 0,
			y: 0,
			width: 320,
			height: 200,
		});
	});
	it("rejects route collisions and unsafe registry paths", () => {
		const app = {
			id: "a",
			view: "about" as const,
			path: "/a/",
			title: "A",
			description: "A",
			icon: "apps",
		};
		expect(() => createRegistry([app, { ...app, id: "b" }])).toThrow();
		expect(() => createRegistry([{ ...app, path: "https://other.test/" }])).toThrow();
	});
});
