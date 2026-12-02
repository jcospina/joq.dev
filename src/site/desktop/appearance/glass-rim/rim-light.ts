import type { Point } from "../../../geometry";
import type { Layer, Scene } from "./types";

/**
 * The rim's four inset-shadow light layers, mirroring .glass-lens::after in rim.css so the GPU and
 * CSS rims match. Each packs [offset x, offset y, blur, spread] and an RGBA colour.
 */
interface Lighting {
	shapes: number[];
	colors: number[];
}

interface Placed {
	layer: Layer;
	x: number;
	y: number;
	spread: number;
}

/** Windows and the lab panel: offsets follow the light direction (lx, ly). */
function around(scene: Scene, lx: number, ly: number): Placed[] {
	const { sliver, glint, far, cast } = scene;
	return [
		{ layer: sliver, x: 0, y: 0, spread: sliver.spread },
		{ layer: glint, x: -lx * glint.offset, y: -ly * glint.offset, spread: glint.spread },
		{ layer: far, x: lx * far.offset, y: ly * far.offset, spread: far.spread },
		{ layer: cast, x: 0, y: 0, spread: cast.spread },
	];
}

/** The header's single bottom rim: light gathers along the edge, with no glint. */
function bottom(scene: Scene): Placed[] {
	const { sliver, glint, far, cast } = scene;
	return [
		{ layer: { ...sliver, blur: 0 }, x: 0, y: -sliver.spread, spread: 0 },
		{
			layer: { ...glint, color: { day: [0, 0, 0, 0], night: [0, 0, 0, 0] } },
			x: 0,
			y: 0,
			spread: 0,
		},
		{ layer: far, x: 0, y: -(far.offset + 1), spread: far.spread - 1 },
		{ layer: cast, x: 0, y: -cast.blur / 2, spread: -cast.blur / 2 },
	];
}

export function rimLighting(
	scene: Scene,
	light: Point & { night: boolean },
	bottomOnly: boolean,
): Lighting {
	const placed = bottomOnly ? bottom(scene) : around(scene, light.x, light.y);
	return {
		shapes: placed.flatMap(({ layer, x, y, spread }) => [x, y, layer.blur, spread]),
		colors: placed.flatMap(({ layer }) => (light.night ? layer.color.night : layer.color.day)),
	};
}
