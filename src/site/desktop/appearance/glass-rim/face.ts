import { cssNumber } from "./css-number";
import { type Probe, parseMix } from "./scene";
import type { Face } from "./types";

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

function holeOf(el: HTMLElement): Pick<Face, "hole" | "holeRadius"> {
	const pane = el.matches(".window")
		? el.querySelector<HTMLElement>(":scope > .window-content")
		: null;
	if (!pane) {
		return { hole: [0, 0, 0, 0], holeRadius: 0 };
	}
	return {
		hole: [pane.offsetLeft, pane.offsetTop, pane.offsetWidth, pane.offsetHeight],
		holeRadius: cssNumber(getComputedStyle(pane).borderTopLeftRadius),
	};
}

/** Read only when geometry may have changed; blur and saturation tokens are registered in rim.css. */
export function faceOf(el: HTMLElement, probe: Probe, rimTint: number): Face {
	const style = getComputedStyle(el);
	return {
		faceBlur: cssNumber(style.getPropertyValue("--face-blur")),
		saturation: cssNumber(style.getPropertyValue("--face-saturation"), 1),
		faceAlpha: alphaOf(el, probe, rimTint, style),
		radius: cssNumber(style.borderTopLeftRadius),
		...holeOf(el),
	};
}
