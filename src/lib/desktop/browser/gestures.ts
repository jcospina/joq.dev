import { clampRect, type Rect } from "../core/model";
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
	const resize = handle.hasAttribute("data-resize");
	const width = desktop.clientWidth,
		height = desktop.clientHeight;
	let latest = start;
	let frame = 0;
	let ended = false;
	if (!resize) {
		node.style.willChange = "transform";
	}
	const move = (e: PointerEvent) => {
		latest = clampRect(
			resize
				? { ...start, width: start.width + e.clientX - x, height: start.height + e.clientY - y }
				: { ...start, x: start.x + e.clientX - x, y: start.y + e.clientY - y },
			width,
			height,
		);
		if (!frame) {
			frame = requestAnimationFrame(() => {
				if (resize) {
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
