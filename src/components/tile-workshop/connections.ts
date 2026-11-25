import { type Biome, biomes } from "./climate";
import { noise, surface, TILE } from "./tiles";

// Shore bits run clockwise from the NW corner. Road bits run clockwise from the N edge.
export const shoreNames = [
	"Land",
	"Inlet NW",
	"Inlet NE",
	"North bank",
	"Inlet SE",
	"Diagonal NW–SE",
	"East bank",
	"Point SW",
	"Inlet SW",
	"West bank",
	"Diagonal NE–SW",
	"Point SE",
	"South bank",
	"Point NE",
	"Point NW",
	"Water",
];
export const roadNames = [
	"Clearing",
	"End N",
	"End E",
	"Bend NE",
	"End S",
	"Straight NS",
	"Bend SE",
	"Junction NES",
	"End W",
	"Bend NW",
	"Straight EW",
	"Junction NEW",
	"Bend SW",
	"Junction NSW",
	"Junction ESW",
	"Crossroads",
];

function shoreCoverage(mask: number, x: number, y: number) {
	// Interpolate on integer pixel coordinates so adjacent masks classify their shared edge identically.
	const end = TILE - 1;
	if (mask === 5) {
		return (end - Math.min(x + y, 2 * end - x - y)) / end;
	}
	if (mask === 10) {
		return Math.abs(x - y) / end;
	}
	const top = (mask & 1) * (end - x) + ((mask >> 1) & 1) * x;
	const bottom = ((mask >> 3) & 1) * (end - x) + ((mask >> 2) & 1) * x;
	return (top * (end - y) + bottom * y) / (end * end);
}

function bankColor(level: number, biome: Biome) {
	if (level < 0.4 || level > 0.59) {
		return undefined;
	}
	return level >= 0.5 ? "#add9c8" : biomes[biome].bank;
}

export function shoreLayers(mask: number, biome: Biome) {
	const waterMask = surface(TILE);
	const rim = surface(TILE);
	const water = waterMask.getContext("2d");
	const edge = rim.getContext("2d");
	if (!water || !edge) {
		return { waterMask, rim };
	}
	for (let pixel = 0; pixel < TILE * TILE; pixel++) {
		const x = pixel % TILE;
		const y = Math.floor(pixel / TILE);
		const level = shoreCoverage(mask, x, y);
		if (level >= 0.5) {
			water.fillRect(x, y, 1, 1);
		}
		const color = bankColor(level, biome);
		if (!color) {
			continue;
		}
		edge.fillStyle = color;
		edge.fillRect(x, y, 1, 1);
	}
	return { waterMask, rim };
}

function onRoad(mask: number, x: number, y: number) {
	const inset = TILE / 4;
	const middleX = x >= inset && x < TILE - inset;
	const middleY = y >= inset && y < TILE - inset;
	if (middleX && middleY) {
		return true;
	}
	const vertical = (y < inset ? 1 : 4) & mask;
	const horizontal = (x < inset ? 8 : 2) & mask;
	return Boolean((middleX && vertical) || (middleY && horizontal));
}

export function roadTile(mask: number, biome: Biome) {
	const canvas = surface(TILE);
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		return canvas;
	}
	for (let y = 0; y < TILE; y++) {
		for (let x = 0; x < TILE; x++) {
			if (!onRoad(mask, x, y)) {
				continue;
			}
			const edge =
				!onRoad(mask, x - 1, y) ||
				!onRoad(mask, x + 1, y) ||
				!onRoad(mask, x, y - 1) ||
				!onRoad(mask, x, y + 1);
			ctx.fillStyle = roadColor(biome, edge, noise(x, y, 14));
			ctx.fillRect(x, y, 1, 1);
		}
	}
	return canvas;
}

function roadColor(biome: Biome, edge: boolean, grain: number) {
	if (edge) {
		return "#9d9066";
	}
	if (grain < 0.07) {
		return "#b59d70";
	}
	if (grain > 0.94) {
		return "#e3cc98";
	}
	return biomes[biome].path;
}

export function composeShore(
	land: HTMLCanvasElement,
	water: HTMLCanvasElement,
	layers: ReturnType<typeof shoreLayers>,
) {
	const tile = surface(TILE);
	const ctx = tile.getContext("2d");
	if (!ctx) {
		return tile;
	}
	ctx.drawImage(water, 0, 0);
	ctx.globalCompositeOperation = "destination-in";
	ctx.drawImage(layers.waterMask, 0, 0);
	ctx.globalCompositeOperation = "destination-over";
	ctx.drawImage(land, 0, 0);
	ctx.globalCompositeOperation = "source-over";
	ctx.drawImage(layers.rim, 0, 0);
	return tile;
}
