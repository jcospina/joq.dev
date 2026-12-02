import type { Point } from "../../../site/geometry";
import type { Wallpaper } from "../../../site/wallpaper/live";
import { type Chart, limits, type Pair } from "../studio/controls";

export interface ChartView extends Wallpaper {
	chart: Chart;
	pair: Pair;
}
export const unit = (v: number) => Math.max(0, Math.min(1, v));
export function position(view: ChartView): Point {
	function coordinate(key: Pair["x"]) {
		const k = limits.get(key);
		return k ? (view.settings[key] - k.min) / (k.max - k.min) : 0;
	}
	return { x: coordinate(view.pair.x), y: coordinate(view.pair.y) };
}
export function chartBox(width: number, height: number) {
	const inset = Math.min(17, Math.max(8, Math.min(width, height) / 6));
	return {
		left: inset,
		top: inset,
		width: Math.max(1, width - 2 * inset),
		height: Math.max(1, height - 2 * inset),
	};
}
// Draw a section-specific field beneath the buoy, using the same settings as the desktop.
function wave(x: number, phase: number, view: ChartView) {
	if (view.chart.id !== "waves") {
		return 0.2 * Math.sin(x * 6.4 + phase) + 0.1 * Math.sin(x * 11.3 - phase * 1.8);
	}
	const s = view.settings;
	return (
		0.14 * Math.sin(x * (1 + s.xFrequency * 0.07) + (s.phaseX * Math.PI) / 180 + phase) +
		0.08 * Math.cos(x * (1 + s.yFrequency * 0.045) + (s.phaseY * Math.PI) / 180 - phase)
	);
}
function contours(ctx: CanvasRenderingContext2D, w: number, h: number, view: ChartView) {
	const s = view.settings;
	let weight = 1;
	const minorInk = view.inks.base[2] ?? view.inks.primary;
	let spacing = 9;
	ctx.save();
	if (view.chart.id === "strands") {
		weight = 0.5 + s.weight * 0.005;
		spacing = 13 - 0.074 * s.amount;
		ctx.setLineDash([8 + s.shape * 1.3, 4 + (100 - s.shape) * 0.18]);
		ctx.globalAlpha = Math.min(1, 0.3 + s.opacity * 0.006);
	}
	for (let row = -12; row < h / spacing + 15; row++) {
		ctx.beginPath();
		ctx.lineDashOffset = row * 13;
		for (let px = -3; px < w + 3; px += 3) {
			const x = px / w,
				phase = row * 0.105;
			const y = row * spacing + h * wave(x, phase, view);
			ctx.lineTo(px, y);
		}
		ctx.lineWidth = (row % 5 === 0 ? 1.35 : 0.7) * weight;
		ctx.strokeStyle = row % 5 === 0 ? view.inks.primary : minorInk;
		ctx.stroke();
	}
	ctx.restore();
}
function flowArrows(
	ctx: CanvasRenderingContext2D,
	w: number,
	h: number,
	{ settings: s, inks }: ChartView,
) {
	const direction = (s.heading * Math.PI) / 180;
	for (let y = 19; y < h; y += 27) {
		for (let x = 20; x < w; x += 30) {
			const bend =
				(0.7 * Math.sin((x / w) * 5) * s.xBend) / 100 + (Math.cos((y / h) * 4) * s.yBend) / 100;
			const a =
				direction +
				bend +
				((s.eddy * Math.PI) / 180) * Math.exp(-8 * ((x / w - 0.5) ** 2 + (y / h - 0.5) ** 2));
			ctx.save();
			ctx.translate(x, y);
			ctx.rotate(a);
			ctx.fillStyle = inks.secondary;
			ctx.beginPath();
			ctx.moveTo(5, 0);
			ctx.lineTo(-3, -2);
			ctx.lineTo(-1, 0);
			ctx.lineTo(-3, 2);
			ctx.closePath();
			ctx.fill();
			ctx.restore();
		}
	}
}
function origins(
	ctx: CanvasRenderingContext2D,
	w: number,
	h: number,
	{ settings: s, inks }: ChartView,
) {
	// A sunflower distribution makes changes in the seed field's spread and center pull visible.
	for (let i = 1; i <= 360; i++) {
		const r = (i / 360) ** ((1 + s.cluster / 100) * 0.5),
			a = i * 2.399963;
		const x = w * (0.5 + (0.5 * r * Math.cos(a) * s.spreadX) / 100),
			y = h * (0.5 + (0.5 * r * Math.sin(a) * s.spreadY) / 100);
		dot(ctx, { x, y }, i % 9 === 0 ? 1.8 : 1.1, i % 9 === 0 ? inks.secondary : inks.primary);
	}
}
function field(ctx: CanvasRenderingContext2D, w: number, h: number, view: ChartView) {
	if (view.chart.id === "origins") {
		origins(ctx, w, h, view);
		return;
	}
	contours(ctx, w, h, view);
	if (view.chart.id === "flow") {
		flowArrows(ctx, w, h, view);
	}
}
function dot(ctx: CanvasRenderingContext2D, p: Point, r: number, color: string) {
	ctx.beginPath();
	ctx.arc(p.x, p.y, r, 0, 2 * Math.PI);
	ctx.fillStyle = color;
	ctx.fill();
}
function line(ctx: CanvasRenderingContext2D, a: Point, b: Point) {
	ctx.beginPath();
	ctx.moveTo(a.x, a.y);
	ctx.lineTo(b.x, b.y);
	ctx.stroke();
}
function grid(ctx: CanvasRenderingContext2D, box: ReturnType<typeof chartBox>, color: string) {
	const count = 6;
	ctx.strokeStyle = color;
	ctx.globalAlpha = 0.24;
	for (let i = 0; i <= count; i++) {
		const x = box.left + (box.width * i) / count,
			y = box.top + (box.height * i) / count;
		ctx.lineWidth = 0.65;
		line(ctx, { x, y: box.top }, { x, y: box.top + box.height });
		line(ctx, { x: box.left, y }, { x: box.left + box.width, y });
	}
}
export function paintChart(canvas: HTMLCanvasElement, view: ChartView) {
	const w = canvas.clientWidth,
		h = canvas.clientHeight;
	if (!w || !h) {
		return;
	}
	const scale = Math.min(devicePixelRatio, 2);
	canvas.width = Math.round(w * scale);
	canvas.height = Math.round(h * scale);
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		return;
	}
	ctx.scale(scale, scale);
	field(ctx, w, h, view);
	const box = chartBox(w, h);
	grid(ctx, box, view.inks.primary);
	const p = position(view);
	canvas.parentElement?.style.setProperty("--buoy-x", `${box.left + box.width * p.x}px`);
	canvas.parentElement?.style.setProperty("--buoy-y", `${box.top + box.height * (1 - p.y)}px`);
}
