/**
 * The shapes the rim passes between its stages: tokens read into a scene, surfaces measured into
 * faces and panes, and both packed into one RimDraw for the GPU. Lengths are CSS px.
 */
import type { RimRenderer } from "./rim-gl";

/** sRGB channels from 0 to 1, as WebGL takes them; the palette works in 0 to 255. */
export type UnitRgb = [number, number, number];
export type UnitRgba = [number, number, number, number];
interface DayNight<T> {
	day: T;
	night: T;
}

/** One inset-shadow-like layer of the rim's light. */
export interface Layer {
	/** Offset toward the light (multiplied by the light direction), or fixed. */
	offset: number;
	blur: number;
	spread: number;
	color: DayNight<UnitRgba>;
}

/** Follows the light: sky, wallpaper and tint. */
export interface Light {
	origin: number;
	nightRadius: number;
	stops: [number, number, number, number];
	ground: UnitRgb[];
	wallpaperFx: [number, number, number];
	/** The paper glass is tinted with, by day and by night. */
	paper: DayNight<UnitRgb>;
	tint: DayNight<UnitRgba>;
}

/** Fixed by the --rim-* tokens: the four light layers. */
export interface Glass {
	/** How much paper the clear rim mixes in. */
	rimTint: number;
	sliver: Layer;
	glint: Layer;
	far: Layer;
	cast: Layer;
}

export type Scene = Light & Glass;

/** What the rim must match on a frosted face; it never changes with the light. */
export interface Face {
	faceBlur: number;
	saturation: number;
	/** How much paper the face mixes in, by day and by night. */
	faceAlpha: DayNight<number>;
	radius: number;
	hole: [number, number, number, number];
	holeRadius: number;
}

export interface Optics {
	width: number;
	depth: number;
	gap: number;
	softness: number;
	soft: boolean;
	dispersion: number;
}

/** A surface's layout and face, measured only when geometry may have changed. */
interface Shape {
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

/** Pre-blurred copies of the wallpaper for deep frost, with the blur each one holds. */
export interface Frost {
	a: HTMLCanvasElement;
	b: HTMLCanvasElement;
	sigmas: [number, number];
}

/** Values one draw needs, flat because each key is one shader uniform. */
export interface RimDraw {
	size: [number, number];
	density: number;
	box: [number, number, number, number];
	radius: number;
	bottomOnly: boolean;
	/** The content pane cut out of a window frame: x, y, width, height (zero when none). */
	hole: Face["hole"];
	holeRadius: number;
	rim: [number, number, number, number];
	softProfile: boolean;
	dispersion: number;
	reach: number;
	world: [number, number];
	wallpaperFx: Light["wallpaperFx"];
	origin: number;
	stops: Light["stops"];
	ground: number[];
	ghosts: number[];
	ghostRadii: number[];
	tintDay: number[];
	tintNight: number[];
	faceTintDay: number[];
	faceTintNight: number[];
	nightRadius: number;
	layerShapes: number[];
	layerColors: number[];
	faceBlur: number;
	saturation: number;
	texelScale: number;
	/** Blur of the two pre-blurred wallpaper copies (0 when there are none). */
	frostSigmas: Frost["sigmas"];
}
