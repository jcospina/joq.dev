import { type Probe, parseMix } from "./scene";

/**
 * A glass surface's frosted face, as the rim must match it: how deeply it blurs, its saturation,
 * how strongly it tints, its corner radius and the content pane cut out of a window frame.
 *
 * None of this changes with the light, so lens.ts reads it only when geometry may have changed.
 * Blur and saturation come from --face-blur and --face-saturation (registered in rim.css), so
 * they arrive as plain values.
 */
export interface Face {
	faceBlur: number;
	saturation: number;
	/** How much paper the face mixes in, by day and by night. */
	faceAlpha: { day: number; night: number };
	radius: number;
	hole: [number, number, number, number];
	holeRadius: number;
}

function number(style: CSSStyleDeclaration, name: string, fallback: number) {
	const value = Number.parseFloat(style.getPropertyValue(name));
	return Number.isFinite(value) ? value : fallback;
}

/** A frame's face shares the rim's tint; the header and lab panel mix their own. */
function alphaOf(el: HTMLElement, probe: Probe, rimTint: number, style: CSSStyleDeclaration) {
	if (el.matches(".window")) {
		return { day: rimTint, night: rimTint };
	}
	const alpha = (name: string) => {
		const color = style.getPropertyValue(name);
		return parseMix(color)?.[3] ?? probe.resolve(color)[3];
	};
	return { day: alpha("--light-color-day"), night: alpha("--light-color-night") };
}

function holeOf(el: HTMLElement) {
	const pane = el.matches(".window")
		? el.querySelector<HTMLElement>(":scope > .window-content")
		: null;
	if (!pane) {
		return { hole: [0, 0, 0, 0] as Face["hole"], holeRadius: 0 };
	}
	return {
		hole: [pane.offsetLeft, pane.offsetTop, pane.offsetWidth, pane.offsetHeight] as Face["hole"],
		holeRadius: Number.parseFloat(getComputedStyle(pane).borderTopLeftRadius) || 0,
	};
}

export function faceOf(el: HTMLElement, probe: Probe, rimTint: number): Face {
	const style = getComputedStyle(el);
	return {
		faceBlur: number(style, "--face-blur", 0),
		saturation: number(style, "--face-saturation", 1),
		faceAlpha: alphaOf(el, probe, rimTint, style),
		radius: Number.parseFloat(style.borderTopLeftRadius) || 0,
		...holeOf(el),
	};
}
