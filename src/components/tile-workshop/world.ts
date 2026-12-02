import { type Biome, biomes, type TimeOfDay } from "./climate";
import type { Kit } from "./kit";
import { type Bridge, layout } from "./layout";
import type { Camera } from "./pan";
import type { Building } from "./pieces";
import { type Material, noise, TILE } from "./tiles";

export interface WorkshopState extends Camera {
	seed: number;
	grid: boolean;
	biome: Biome;
	light: TimeOfDay;
}
export type Enabled = Record<Material, number[]>;
type Layout = ReturnType<typeof layout>;
type Frame = {
	ctx: CanvasRenderingContext2D;
	state: WorkshopState;
	kit: Kit;
	enabled: Enabled;
	map: Layout;
};
type Bounds = { left: number; top: number; right: number; bottom: number };

function shoreMask(map: Layout, x: number, y: number) {
	return (
		Number(map.wet(x, y)) +
		2 * Number(map.wet(x + 1, y)) +
		4 * Number(map.wet(x + 1, y + 1)) +
		8 * Number(map.wet(x, y + 1))
	);
}
function roadMask(map: Layout, x: number, y: number) {
	return (
		Number(map.road(x, y - 1)) +
		2 * Number(map.road(x + 1, y)) +
		4 * Number(map.road(x, y + 1)) +
		8 * Number(map.road(x - 1, y))
	);
}
function variant(s: Frame, material: Material, x: number, y: number) {
	const list = s.enabled[material];
	return list[Math.floor(noise(x, y, s.state.seed) * list.length)] ?? 0;
}
function draw(
	ctx: CanvasRenderingContext2D,
	art: HTMLCanvasElement | undefined,
	x: number,
	y: number,
) {
	if (art) {
		ctx.drawImage(art, Math.round(x * TILE), Math.round(y * TILE));
	}
}
function ground(s: Frame, x: number, y: number) {
	const grass = variant(s, "grass", x, y);
	const water = variant(s, "water", x, y);
	const mask = shoreMask(s.map, x, y);
	draw(s.ctx, s.kit.shores[mask]?.[grass]?.[water], x, y);
	if (s.map.road(x, y)) {
		draw(s.ctx, s.kit.roads[roadMask(s.map, x, y)], x, y);
	}
}
function structure(s: Frame, key: Building, x: number, y: number) {
	const material = key === "roof" || key === "ridge" || key === "eave" ? "brick" : "wood";
	draw(s.ctx, s.kit.buildings[key][variant(s, material, x, y)], x, y);
}
function crossing(s: Frame, bridge: Bridge) {
	const { row, left, right } = bridge;
	for (let x = left; x <= right; x++) {
		structure(s, "deck", x, row);
		structure(s, "deck", x, row + 1);
		structure(s, "rail", x, row - 0.2);
		structure(s, "rail", x, row + 1.86);
	}
}

function cottage(s: Frame) {
	const left = s.map.houseX;
	for (let x = left; x < left + 5; x++) {
		structure(s, "wall", x, -1);
		structure(s, "ridge", x, -4);
		structure(s, "roof", x, -3);
		structure(s, "eave", x, -2);
	}
	structure(s, "chimney", left + 3, -4.65);
	structure(s, "shutter", left, -1);
	structure(s, "window", left + 4, -1);
	structure(s, "closed", left + 2, -1);
}
function occupied(s: Frame, x: number, y: number) {
	const left = s.map.houseX;
	if (x >= left - 1 && x <= left + 5 && y >= -5 && y <= 1) {
		return true;
	}
	if (
		s.map.bridges.some(
			(b) => y >= b.row - 1 && y <= b.row + 2 && x >= b.left - 1 && x <= b.right + 1,
		)
	) {
		return true;
	}
	return shoreMask(s.map, x, y) !== 0 || s.map.road(x, y) || s.map.road(x, y + 1);
}
function vegetation(s: Frame, bounds: Bounds) {
	const { flora, density } = biomes[s.state.biome];
	for (let y = bounds.top; y < bounds.bottom + 3; y++) {
		for (let x = bounds.left - 2; x < bounds.right + 2; x++) {
			if (noise(x, y, s.state.seed + 33) > density || occupied(s, x, y)) {
				continue;
			}
			const prop = flora[Math.floor(noise(x, y, s.state.seed + 123) * flora.length)];
			if (!prop) {
				continue;
			}
			const art = s.kit.props[prop];
			const foot = Math.floor((y + 0.6 + noise(x, y, s.state.seed) * 0.35) * TILE);
			s.ctx.drawImage(art, (x + 0.5) * TILE - art.width / 2, foot - art.height);
		}
	}
}

function grid(ctx: CanvasRenderingContext2D, b: Bounds, line: number) {
	ctx.fillStyle = "rgba(22,35,44,.34)";
	for (let x = b.left; x < b.right; x++) {
		ctx.fillRect(x * TILE, b.top * TILE, line, (b.bottom - b.top) * TILE);
	}
	for (let y = b.top; y < b.bottom; y++) {
		ctx.fillRect(b.left * TILE, y * TILE, (b.right - b.left) * TILE, line);
	}
}

export function drawWorld(
	ctx: CanvasRenderingContext2D,
	state: WorkshopState,
	kit: Kit,
	enabled: Enabled,
) {
	const { width, height } = ctx.canvas;
	const cell = state.size;
	const ox = Math.round(width / 2 + state.x * cell),
		oy = Math.round(height / 2 + state.y * cell);
	const bounds = {
		left: Math.floor(-ox / cell),
		right: Math.ceil((width - ox) / cell),
		top: Math.floor(-oy / cell),
		bottom: Math.ceil((height - oy) / cell),
	};
	const frame = { ctx, state, kit, enabled, map: layout(state.seed, state.biome) };
	ctx.save();
	ctx.translate(ox, oy);
	ctx.scale(cell / TILE, cell / TILE);
	ctx.imageSmoothingEnabled = false;
	for (let y = bounds.top; y < bounds.bottom; y++) {
		for (let x = bounds.left; x < bounds.right; x++) {
			ground(frame, x, y);
		}
	}
	for (const bridge of frame.map.bridges) {
		crossing(frame, bridge);
	}
	cottage(frame);
	vegetation(frame, bounds);
	draw(ctx, kit.props.player, frame.map.houseX + 2, 0.25);
	if (state.grid) {
		grid(ctx, bounds, TILE / cell);
	}
	ctx.restore();
}
