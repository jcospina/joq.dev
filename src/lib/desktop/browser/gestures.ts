import { clampRect, type Rect, resizeRect } from "../core/model";
import { paintRect, rect } from "./geometry";

interface Gesture {
	event: PointerEvent;
	node: HTMLElement;
	handle: HTMLElement;
	desktop: HTMLElement;
	onCommit: (rect: Rect) => void;
	onEnd: () => void;
}

/** Returns a finisher that also cancels pending animation and releases listeners. */
export function startGesture({ event, node, handle, desktop, onCommit, onEnd }: Gesture) {
	const start = rect(node);
	const x = event.clientX,
		y = event.clientY;
	const edge = handle.getAttribute("data-resize");
	const width = desktop.clientWidth,
		height = desktop.clientHeight;
	let latest = start;
	let frame = 0;
	let ended = false;
	if (edge === null) {
		node.style.willChange = "transform";
	}
	const move = (e: PointerEvent) => {
		const dx = e.clientX - x;
		const dy = e.clientY - y;
		latest =
			edge === null
				? clampRect({ ...start, x: start.x + dx, y: start.y + dy }, width, height)
				: resizeRect(start, edge || "se", [dx, dy], { width, height });
		if (!frame) {
			frame = requestAnimationFrame(() => {
				if (edge !== null) {
					paintRect(node, latest);
				} else {
					node.style.transform = `translate(${latest.x - start.x}px, ${latest.y - start.y}px)`;
				}
				frame = 0;
			});
		}
	};
	const end = () => {
		if (ended) {
			return;
		}
		ended = true;
		onEnd();
		cancelAnimationFrame(frame);
		node.style.transform = "";
		node.style.willChange = "";
		handle.removeEventListener("pointermove", move);
		handle.removeEventListener("pointerup", end);
		handle.removeEventListener("pointercancel", end);
		handle.removeEventListener("lostpointercapture", end);
		onCommit(latest);
	};
	handle.addEventListener("pointermove", move);
	handle.addEventListener("pointerup", end);
	handle.addEventListener("pointercancel", end);
	handle.addEventListener("lostpointercapture", end);
	return end;
}
