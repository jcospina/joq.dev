import { describe, expect, it } from "vitest";
import { legacyColors } from "./scrollbars";

describe("legacyColors", () => {
	it("rewrites a color-mix thumb as legacy rgba so fades keep its hue", () => {
		expect(legacyColors("color(srgb 0.941177 0.898039 0.796078 / 0.46) rgba(0, 0, 0, 0)")).toBe(
			"rgba(240, 229, 203, 0.46) rgba(0, 0, 0, 0)",
		);
	});

	it("treats a missing alpha as opaque and leaves legacy colours alone", () => {
		expect(legacyColors("color(srgb 0 0.5 1) rgba(1, 2, 3, 0.5)")).toBe(
			"rgba(0, 128, 255, 1) rgba(1, 2, 3, 0.5)",
		);
	});
});
