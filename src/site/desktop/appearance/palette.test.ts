import { assert, test } from "vitest";
import { colorToken, contrast, mapColor, paletteAt, parseColor, surfaces } from "./palette";

const sides = ["day", "night"] as const;
const roles = ["ink", "muted"] as const;
const sideRoles = sides.flatMap((side) => roles.map((role) => ({ side, role })));

test("both sides of the moving light field keep their own text readable at all 1001 positions", () => {
	let minimum = 21;
	for (let step = 0; step <= 1000; step++) {
		const p = paletteAt(step / 10);
		for (const surface of surfaces) {
			for (const { side, role } of sideRoles) {
				const material = parseColor(colorToken(p, `${surface}-${side}`));
				const ink = parseColor(colorToken(p, `${surface}-${side}-${role}`));
				const ratio = contrast(material, ink);
				minimum = Math.min(minimum, ratio);
				assert.ok(ratio >= 4.5, `${step / 10} ${surface}-${side}-${role}: ${ratio}`);
			}
		}
	}
	console.log(
		`24,024 field-side text pairs checked; minimum ${minimum.toFixed(3)}:1. The browser-antialiased hard boundary is not a flat-color contrast claim.`,
	);
});

test("no threshold changes any foreground or material color", () => {
	let previous = paletteAt(0);
	for (let step = 1; step <= 1000; step++) {
		const next = paletteAt(step / 10);
		for (const [key, color] of Object.entries(next)) {
			if (color.startsWith("rgb") || color.startsWith("#")) {
				const a = parseColor(colorToken(previous, key));
				const b = parseColor(color);
				assert.ok(
					mapColor(a, (v, i) => Math.abs(v - b[i])).every((v) => v < 2),
					`${key} jumps at ${step / 10}`,
				);
			}
		}
		previous = next;
	}
});

test("menu bar and dock glass keep normal and muted ink at AA over black and white backdrops", () => {
	let minimum = 21;
	// Black and white bound any backdrop channel behind the 84% tint.
	for (let step = 0; step <= 1000; step++) {
		const p = paletteAt(step / 10);
		for (const { side, role } of sideRoles) {
			const material = parseColor(colorToken(p, `paper-${side}`));
			const ink = parseColor(colorToken(p, `paper-${side}-${role}`));
			for (const backdrop of [0, 255]) {
				const ratio = contrast(
					mapColor(material, (v) => v * 0.84 + backdrop * 0.16),
					ink,
				);
				minimum = Math.min(minimum, ratio);
				assert.ok(ratio >= 4.5, `${step / 10} ${side} ${role} over ${backdrop}: ${ratio}`);
			}
		}
	}
	console.log(
		`Menu bar and dock composited text minimum: ${minimum.toFixed(3)}:1; antialiased boundaries excluded.`,
	);
});

test("Cool White stays fixed on the daylight side as the night field crosses it", () => {
	for (const position of [0, 25, 50, 75, 100]) {
		const palette = paletteAt(position);
		assert.deepEqual(parseColor(colorToken(palette, "paper-day")), [246, 249, 252]);
		assert.deepEqual(parseColor(colorToken(palette, "accent-day")), [40, 91, 141]);
		assert.equal(palette["paper-day-ink"], "#203d57");
	}
	assert.deepEqual(parseColor(paletteAt(0).ground), [213, 222, 229]);
	assert.deepEqual(parseColor(paletteAt(100).ground), [23, 31, 33]);
});

test("50% window glass keeps primary and muted ink readable on the day and night desktops", () => {
	const warm = [255, 227, 173] as const;
	for (const [value, side] of [
		[0, "day"],
		[100, "night"],
	] as const) {
		const p = paletteAt(value);
		const paper = parseColor(colorToken(p, `paper-${side}`));
		const ground = parseColor(p.ground);
		for (const sheen of [0, 8 / 255]) {
			const surface = mapColor(
				paper,
				(v, i) => ((v + ground[i]) / 2) * (1 - sheen) + warm[i] * sheen,
			);
			for (const role of roles) {
				assert.ok(contrast(surface, parseColor(colorToken(p, `paper-${side}-${role}`))) >= 4.5);
			}
		}
	}
});
