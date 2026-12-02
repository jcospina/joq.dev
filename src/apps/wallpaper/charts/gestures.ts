import type { Point } from "../../../site/geometry";
import { limits } from "../studio/controls";
import { type ChartView, chartBox, position, unit } from "./chart";

interface Pad {
	view: () => ChartView;
	move: (p: Point) => void;
	begin: () => void;
}
export function bindChart(el: HTMLElement, pad: Pad, signal: AbortSignal) {
	let sample: ((event: PointerEvent) => void) | undefined;
	el.addEventListener(
		"pointerdown",
		(e) => {
			if (!e.isPrimary || e.button !== 0) {
				return;
			}
			e.preventDefault();
			el.focus({ preventScroll: true });
			el.setPointerCapture(e.pointerId);
			const rect = el.getBoundingClientRect(),
				box = chartBox(rect.width, rect.height);
			const point = (event: PointerEvent) => ({
				x: unit((event.clientX - rect.left - box.left) / box.width),
				y: unit(1 - (event.clientY - rect.top - box.top) / box.height),
			});
			pad.begin();
			sample = (event) => pad.move(point(event));
			sample(e);
		},
		{ signal },
	);
	el.addEventListener(
		"pointermove",
		(e) => {
			if (el.hasPointerCapture(e.pointerId)) {
				sample?.(e);
			}
		},
		{ signal },
	);
	el.addEventListener(
		"lostpointercapture",
		() => {
			sample = undefined;
		},
		{ signal },
	);
	const arrows: Record<string, Point> = {
		ArrowLeft: { x: -1, y: 0 },
		ArrowRight: { x: 1, y: 0 },
		ArrowDown: { x: 0, y: -1 },
		ArrowUp: { x: 0, y: 1 },
	};
	el.addEventListener(
		"keydown",
		(e) => {
			const d = arrows[e.key];
			if (!d) {
				return;
			}
			e.preventDefault();
			const view = pad.view(),
				p = position(view);
			const step = (axis: "x" | "y") => {
				const k = limits.get(view.pair[axis]);
				return e.shiftKey && k ? 1 / (k.max - k.min) : 0.02;
			};
			pad.begin();
			pad.move({ x: unit(p.x + d.x * step("x")), y: unit(p.y + d.y * step("y")) });
		},
		{ signal },
	);
}
