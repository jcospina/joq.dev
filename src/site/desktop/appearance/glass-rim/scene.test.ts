import { describe, expect, it } from "vitest";
import { parseMix, parseUnitRgb } from "./scene";

describe("parseUnitRgb", () => {
	it("reads the palette's hex and rgb() forms as 0–1 channels", () => {
		expect(parseUnitRgb("#d5dee5")).toEqual([213 / 255, 222 / 255, 229 / 255]);
		expect(parseUnitRgb(" #fff ")).toEqual([1, 1, 1]);
		expect(parseUnitRgb("rgb(36.000 43.000 41.000)")).toEqual([36 / 255, 43 / 255, 41 / 255]);
		expect(parseUnitRgb("rgba(255, 0, 0, 0.5)")).toEqual([1, 0, 0]);
		expect(parseUnitRgb("color(srgb 0.5 0.25 1)")).toEqual([0.5, 0.25, 1]);
	});

	it("leaves other syntaxes to the probe", () => {
		expect(parseUnitRgb("color-mix(in srgb, #fff 24%, transparent)")).toBeNull();
		expect(parseUnitRgb("light-dark(#fff, #000)")).toBeNull();
		expect(parseUnitRgb("")).toBeNull();
	});
});

describe("parseMix", () => {
	it("reads a glass tint as its colour and coverage", () => {
		expect(parseMix("color-mix(in srgb, #ffffff 50%, transparent)")).toEqual([1, 1, 1, 0.5]);
		expect(parseMix("color-mix(in srgb, rgb(0 0 255) 24%, transparent)")).toEqual([0, 0, 1, 0.24]);
		// As engines serialise a token written across lines.
		expect(parseMix("color-mix(\n\t\tin srgb,\n\t\t#f6f9fc 50%,\n\t\ttransparent\n\t)")).toEqual([
			246 / 255,
			249 / 255,
			252 / 255,
			0.5,
		]);
	});

	it("leaves other mixes to the probe", () => {
		expect(parseMix("color-mix(in srgb, #fff 50%, #000)")).toBeNull();
		expect(parseMix("color-mix(in oklab, #fff 50%, transparent)")).toBeNull();
	});
});
