import { assert, test } from "vitest";
import { contrast, paletteAt, parseColor, surfaces } from "./palette";

test("both sides of the moving light field keep their own text readable at all 1001 positions", () => {
	let minimum = 21;
	for (let step = 0; step <= 1000; step++) {
		const p = paletteAt(step / 10);
		for (const surface of surfaces)
			for (const side of ["day", "night"])
				for (const role of ["ink", "muted"]) {
					const ratio = contrast(
						parseColor(p[`${surface}-${side}`]),
						parseColor(p[`${surface}-${side}-${role}`]),
					);
					minimum = Math.min(minimum, ratio);
					assert.ok(ratio >= 4.5, `${step / 10} ${surface}-${side}-${role}: ${ratio}`);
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
		for (const key of Object.keys(next).filter(
			(k) => next[k].startsWith("rgb") || next[k].startsWith("#"),
		)) {
			const a = parseColor(previous[key]),
				b = parseColor(next[key]);
			assert.ok(
				a.every((v, i) => Math.abs(v - b[i]) < 2),
				`${key} jumps at ${step / 10}`,
			);
		}
		previous = next;
	}
});
