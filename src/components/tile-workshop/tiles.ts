export const TILE = 32;

export const materials = {
	grass: ["Meadow", "Clover", "Tall grass", "Wildflower"],
	water: ["Ripples", "Current", "Still water", "Whitecaps"],
	wood: ["Oak", "Pine", "Walnut", "Driftwood"],
	brick: ["Terracotta", "Rose clay", "Fired brick", "Weathered"],
} as const;

export type Material = keyof typeof materials;
export const materialNames = Object.keys(materials) as Material[];

export function noise(x: number, y: number, seed: number) {
	let h = Math.imul(x + 307, 374761393) + Math.imul(y + seed, 668265263);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function surface(size: number) {
	const canvas = document.createElement("canvas");
	canvas.width = size;
	canvas.height = size;
	return canvas;
}

// Author motifs on one coordinate grid, then snap their edges to each native bitmap.
export function painter(ctx: CanvasRenderingContext2D, size: number) {
	const edge = (n: number) => Math.round((n * size) / 32);
	return (color: string, [x, y, w, h]: [number, number, number, number]) => {
		ctx.fillStyle = color;
		ctx.fillRect(
			edge(x),
			edge(y),
			Math.max(1, edge(x + w) - edge(x)),
			Math.max(1, edge(y + h) - edge(y)),
		);
	};
}

type Paint = ReturnType<typeof painter>;

function grass(paint: Paint, v: number) {
	paint(["#92bf60", "#8fbd5b", "#8bb958", "#96c061"][v] ?? "#92bf60", [0, 0, 32, 32]);
	for (let i = 0; i < 18; i++) {
		const x = Math.floor(noise(i, v, 23) * 30);
		const y = Math.floor(noise(i, v, 51) * 29);
		paint(i % 3 ? "#a3ca6d" : "#81ad51", [x, y, 2, 1]);
		if (i % 4 > 0) {
			continue;
		}
		grassMotif(paint, v, [x, y], i);
	}
}

function grassMotif(paint: Paint, v: number, [x, y]: [number, number], i: number) {
	paint("#739e4b", [x, y + 2, 3, 1]);
	paint("#729f4b", [x + 1, y, 1, 2]);
	if (v === 1) {
		paint("#659545", [x - 1, y, 2, 2]);
		paint("#bad274", [x + 1, y - 1, 2, 2]);
	} else if (v === 2) {
		paint("#608f42", [x + 2, y - 2, 1, 4]);
		paint("#78a149", [x - 1, y - 1, 1, 3]);
	} else if (v === 3) {
		paint(i % 8 ? "#ffda79" : "#f8f2c5", [x, y, 2, 2]);
	}
}

function water(paint: Paint, v: number) {
	paint(["#56afb9", "#54acb8", "#59b2b9", "#51aab3"][v] ?? "#57afb9", [0, 0, 32, 32]);
	const stride = [3, 4, 8, 2][v] ?? 3;
	const crest = v === 3 ? "#c2e9de" : "#92d5d1";
	for (let i = 0; i < 9; i++) {
		const x = Math.floor(noise(i, v, 411) * 26);
		const y = Math.floor(noise(i, v, 192) * 30);
		const length = (i % 4) + ([4, 8, 2, 5][v] ?? 4);
		paint(i % 2 ? "#64bcc3" : "#4da5b2", [x, y, length, 1]);
		if (i % stride === 0) {
			paint(crest, [x + 1, y - 1, length - 1, 1]);
			paint("#78c8c9", [x + length, y - 2, 2, 1]);
		}
	}
}

const boards = [
	["#b57e50", "#d49d65", "#885c41", "#9e6844"],
	["#c18b58", "#e3b37a", "#986b48", "#b07c4d"],
	["#a4724c", "#c48d5b", "#7b523d", "#90603f"],
	["#b28e69", "#d2ad81", "#866a56", "#a27e5d"],
] as const;

function wood(paint: Paint, v: number) {
	const [base, light, seam, grain] = boards[v] ?? boards[0];
	paint(base, [0, 0, 32, 32]);
	for (let y = 0; y < 32; y += 8) {
		const joint = (y * 2 + v * 5) % 32;
		paint(seam, [0, y, 32, 1]);
		paint(light, [0, y + 1, 32, 1]);
		paint(grain, [joint, y + 2, 1, 6]);
		paint(seam, [(joint + 2) % 32, y + 3, 1, 1]);
		paint(grain, [(joint + 6) % 28, y + 5, 8, 1]);
		paint(light, [(joint + 9) % 25, y + 4, 5, 1]);
	}
}

const masonry = [
	["#bd7052", "#dc9771", "#915d4e"],
	["#c77f65", "#e3a38a", "#a26956"],
	["#ad614c", "#cc8060", "#884f43"],
	["#b58269", "#d4a38a", "#936d5d"],
] as const;

function brick(paint: Paint, v: number) {
	const [base, light, dark] = masonry[v] ?? masonry[0];
	paint(dark, [0, 0, 32, 32]);
	for (let row = 0; row < 4; row++) {
		for (let x = (row % 2) * -8; x < 32; x += 16) {
			paint(base, [x + 1, row * 8 + 1, 14, 6]);
			paint(light, [x + 2, row * 8 + 1, 12, 1]);
			paint(light, [x + 1, row * 8 + 2, 1, 3]);
			paint(dark, [x + 4 + ((row + v) % 4), row * 8 + 5, 2, 1]);
		}
	}
}

const recipes = { grass, water, wood, brick };

export function createTile(material: Material, variant: number, size: number) {
	const canvas = surface(size);
	const ctx = canvas.getContext("2d");
	if (ctx) {
		recipes[material](painter(ctx, size), variant);
	}
	return canvas;
}
