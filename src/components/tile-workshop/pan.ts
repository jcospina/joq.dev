import type { Point } from "../../site/geometry";

export interface Camera extends Point {
	size: number;
}

export function enablePan(canvas: HTMLCanvasElement, camera: Camera, render: () => void) {
	let drag: (Point & { id: number }) | undefined;
	let frame = 0;
	const move = (dx: number, dy: number) => {
		camera.x += dx;
		camera.y += dy;
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(render);
	};
	canvas.addEventListener("pointerdown", (event) => {
		if (!event.isPrimary || event.button !== 0) {
			return;
		}
		drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
		canvas.setPointerCapture(event.pointerId);
	});
	canvas.addEventListener("pointermove", (event) => {
		if (drag?.id !== event.pointerId || !drag) {
			return;
		}
		move((event.clientX - drag.x) / camera.size, (event.clientY - drag.y) / camera.size);
		drag.x = event.clientX;
		drag.y = event.clientY;
	});
	canvas.addEventListener("lostpointercapture", () => {
		drag = undefined;
	});
	const arrows: Record<string, [number, number]> = {
		ArrowLeft: [1, 0],
		ArrowRight: [-1, 0],
		ArrowUp: [0, 1],
		ArrowDown: [0, -1],
	};
	canvas.addEventListener("keydown", (event) => {
		const delta = arrows[event.key];
		if (!delta) {
			return;
		}
		event.preventDefault();
		move(...delta);
	});
}
