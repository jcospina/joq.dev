import { type Material, noise, painter, surface } from "./tiles";

const foliage = ["#315f4c", "#42764d", "#52894f", "#69a153", "#81af58", "#9ac267"] as const;

function oakShade(x: number, y: number, seed: number) {
	let light = 0;
	for (const [cx, cy, radius] of [
		[11, 12, 8],
		[21, 13, 8],
		[17, 7, 8],
		[7, 18, 6],
		[15, 17, 9],
		[23, 19, 6],
	] as const) {
		const dx = (x - cx) / radius;
		const dy = (y - cy) / radius;
		const d = dx * dx + dy * dy;
		const speck = noise(x >> 1, y >> 1, seed);
		if (d < 0.94 + speck * 0.15) {
			light = Math.max(light, 1, Math.floor(3.2 - dx * 1.6 - dy * 1.7 - d * 1.5 + speck * 1.5));
		}
	}
	return light;
}

function pineShade(x: number, y: number, seed: number) {
	for (const [top, height, spread] of [
		[1, 11, 6],
		[6, 12, 9],
		[12, 13, 12],
	] as const) {
		const level = y - top;
		const dx = x - 16;
		if (level < 0 || level > height + Math.floor(noise(x >> 1, top, seed) * 3)) {
			continue;
		}
		if (Math.abs(dx) > (level / height) * spread) {
			continue;
		}
		return Math.floor(3.4 - (dx / spread) * 2 - level / height + noise(x >> 1, y >> 1, seed) * 1.8);
	}
	return 0;
}

export function treeSprite(size: number, pine: boolean, seed: number) {
	const canvas = surface(size);
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		return canvas;
	}
	const paint = painter(ctx, size);
	const shadeAt = pine ? pineShade : oakShade;
	paint("#725339", [13, 19, 5, 11]);
	paint("#916643", [13, 23, 2, 7]);
	paint("#715639", [11, 29, 9, 1]);
	for (let y = 0; y < 28; y++) {
		for (let x = 0; x < 32; x++) {
			const shade = shadeAt(x, y, seed);
			if (shade > 0) {
				paint(foliage[Math.min(5, shade - 1)] ?? foliage[0], [x, y, 1, 1]);
			}
		}
	}
	return canvas;
}

export function rockSprite(size: number) {
	const canvas = surface(size);
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		return canvas;
	}
	const p = painter(ctx, size);
	p("#698750", [4, 22, 25, 3]);
	p("#707d72", [8, 13, 15, 10]);
	p("#707d72", [5, 16, 21, 5]);
	p("#929c8b", [8, 12, 14, 8]);
	p("#aeb7a2", [11, 10, 8, 4]);
	p("#bfc4a6", [8, 14, 5, 2]);
	p("#838f80", [18, 15, 5, 5]);
	p("#8e9a84", [23, 20, 5, 3]);
	return canvas;
}

const cubeColors = {
	grass: ["#97bf63", "#709649", "#a77b51", "#815a41"],
	water: ["#88cdd2", "#62aebd", "#5595ad", "#40788d"],
	wood: ["#e2b581", "#c69864", "#b07a4c", "#875b3b"],
	brick: ["#dca48b", "#c2866d", "#b56f55", "#96583f"],
} as const;

function cubeTone(x: number, y: number, split: number, material: Material) {
	if (y <= split) {
		return noise(x, y, 12) < 0.24 ? 1 : 0;
	}
	if (y === split + 1 && material === "grass") {
		return 1;
	}
	if (noise(x, y, 22) < 0.18) {
		return 2;
	}
	return x < 8 ? 2 : 3;
}

export function drawCube(canvas: HTMLCanvasElement, material: Material) {
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		return;
	}
	const colors = cubeColors[material];
	for (let x = 0; x < 16; x++) {
		const height = Math.floor(Math.min(x, 15 - x) / 2);
		const top = 5 - height;
		const split = 6 + height;
		for (let y = top; y <= split + 5; y++) {
			const tone = cubeTone(x, y, split, material);
			ctx.fillStyle = colors[tone] ?? colors[0];
			ctx.fillRect(x * 2, y * 2, 2, 2);
		}
	}
}
