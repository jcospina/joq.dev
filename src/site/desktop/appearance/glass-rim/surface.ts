import type { Face } from "./face";
import type { RimRenderer } from "./rim-gl";

/** The glass surfaces that carry a rim, and which of their edges it runs along. */
export const kinds = [
	{ selector: ".window", bottomOnly: false },
	{ selector: ".world-bar", bottomOnly: true },
	{ selector: ".lab-panel", bottomOnly: false },
] as const;
export const surfaces = kinds.map(({ selector }) => selector).join(", ");
/** The most windows beneath a surface the rim steps aside for. */
export const ghostLimit = 8;

export const phone = matchMedia("screen and (width <= 1024px)");
export const opaque = matchMedia("(prefers-reduced-transparency: reduce)");

export interface Optics {
	width: number;
	depth: number;
	gap: number;
	softness: number;
	soft: boolean;
	dispersion: number;
}

/** A surface's layout and face, measured only when geometry may have changed. */
export interface Shape {
	box: DOMRect;
	width: number;
	height: number;
	className: string;
	face: Face;
}

export interface Surface {
	lens: HTMLElement;
	canvas: HTMLCanvasElement;
	renderer: RimRenderer | null;
	shape: Shape | null;
	/** Cheap summary of what the last draw depended on. */
	inputs: string;
	key: string;
}

/** A closed window's canvas and context, kept for the next window. */
export interface Spare {
	canvas: HTMLCanvasElement;
	renderer: RimRenderer | null;
}

export interface Pane {
	el: HTMLElement;
	box: DOMRect;
	z: number;
	radius: number;
}

export function readOptics(world: HTMLElement): Optics | null {
	const style = getComputedStyle(world);
	const read = (name: string) => Number.parseFloat(style.getPropertyValue(name)) || 0;
	const optics = {
		width: read("--rim-width"),
		depth: read("--rim-depth"),
		gap: read("--rim-gap"),
		softness: read("--rim-softness"),
		soft: style.getPropertyValue("--rim-profile").trim() === "soft",
		dispersion: read("--rim-dispersion"),
	};
	return optics.width > 0 && optics.depth > 0 ? optics : null;
}

/** Writes only real changes. */
export function set(el: HTMLElement, name: string, value: string) {
	if (el.style.getPropertyValue(name) !== value) {
		el.style.setProperty(name, value);
	}
}

/** Tells CSS whether the GPU draws the rim, so the CSS fallback layers step aside. */
export function mark(lens: HTMLElement, drawn: boolean) {
	if (drawn !== "gpu" in lens.dataset) {
		lens.toggleAttribute("data-gpu", drawn);
	}
}

export function rect(box: DOMRect) {
	return `${box.left},${box.top},${box.width},${box.height}`;
}

function overlaps(a: DOMRect, b: DOMRect) {
	return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** A lens for a surface, reusing a closed window's canvas and context when one is free. */
export function makeLens(surface: HTMLElement, pool: Spare[]): Surface {
	const lens = document.createElement("div");
	lens.className = "glass-lens";
	lens.setAttribute("aria-hidden", "true");
	const spare = pool.pop();
	const canvas = spare?.canvas ?? document.createElement("canvas");
	lens.append(canvas);
	surface.append(lens);
	return { lens, canvas, renderer: spare?.renderer ?? null, shape: null, inputs: "", key: "" };
}

/** Windows stacked under a surface and overlapping it. */
export function beneath(el: HTMLElement, box: DOMRect, panes: Pane[]) {
	const own = panes.find((pane) => pane.el === el);
	return panes
		.filter((pane) => pane.el !== el && (!own || pane.z < own.z) && overlaps(pane.box, box))
		.slice(0, ghostLimit);
}

/** Where the rim lets the real backdrop through instead of the wallpaper it knows. */
export function ghosts(under: Pane[], area: DOMRect) {
	return {
		ghosts: under.flatMap(({ box }) => [
			box.left - area.left,
			box.top - area.top,
			box.width,
			box.height,
		]),
		ghostRadii: under.map(({ radius }) => radius),
	};
}
