import { type Biome, biomes } from "./climate";

type Point = readonly [number, number];
export type Bridge = { row: number; left: number; right: number };

function riverCrossing(river: (y: number) => number, width: number, row: number): Bridge {
	const centers = [river(row), river(row + 1), river(row + 2)];
	return {
		row,
		left: Math.floor(Math.min(...centers) - width) - 1,
		right: Math.ceil(Math.max(...centers) + width) + 1,
	};
}

// Mark the connected cells between each bend in the upstream walking route.
function trailCells(points: Point[]) {
	const cells = new Set<string>();
	for (const [i, point] of points.entries()) {
		const [x, y] = points[i - 1] ?? point;
		const [endX, endY] = point;
		for (let col = Math.min(x, endX); col <= Math.max(x, endX); col++) {
			cells.add(`${col},${y}`);
		}
		for (let row = Math.min(y, endY); row <= Math.max(y, endY); row++) {
			cells.add(`${endX},${row}`);
		}
	}
	return cells;
}

function bankTrail(start: number, column: (y: number) => number, roadY: (x: number) => number) {
	const points: Point[] = [];
	for (let y = start; y <= 0; y++) {
		points.push([column(y), y]);
	}
	const x = column(0);
	points.push([x, roadY(x)]);
	return points;
}

export function layout(seed: number, biome: Biome) {
	const width = biomes[biome].width;
	const river = (y: number) =>
		1.8 + 2.4 * Math.sin(y * 0.19 + (seed % 29) / 11) + 1.1 * Math.sin(y * 0.4 - (seed % 7));
	const wet = (x: number, y: number) =>
		Math.abs(x - river(y)) < width + 0.45 * Math.sin(y * 0.37 + (seed % 5));
	const houseX = Math.floor(Math.min(river(-4), river(-2), river(0)) - width) - 6;
	const main = riverCrossing(river, width, 2);
	const upper = riverCrossing(river, width, -12 - (seed % 4));
	const roadY = (x: number) =>
		2 +
		Math.round(
			Math.sin(x * 0.26 + (seed % 5)) *
				Math.min(2, Math.max(0, Math.abs(x) - Math.max(10, main.right))),
		);
	const bend = (y: number) => Math.sin(y * 0.43 + (seed % 11)) * 1.6;
	const west = (y: number) => Math.floor(Math.min(houseX - 3, river(y) - width - 5) + bend(y));
	const east = (y: number) => Math.ceil(Math.max(main.right + 2, river(y) + width + 4) + bend(y));
	const trail = trailCells([
		...bankTrail(upper.row, west, roadY).reverse(),
		...bankTrail(upper.row, east, roadY),
	]);
	const road = (x: number, y: number) => {
		const row = roadY(x);
		const next = roadY(x + 1);
		if (y >= Math.min(row, next) && y <= Math.max(row, next)) {
			return true;
		}
		if (x === houseX + 2 && y >= 0 && y < row) {
			return true;
		}
		return trail.has(`${x},${y}`);
	};
	return { wet, houseX, road, bridges: [main, upper] };
}
