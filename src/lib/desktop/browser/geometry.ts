import type { Rect } from "../core/model";
export function rect(node: HTMLElement): Rect {
	return {
		x: node.offsetLeft,
		y: node.offsetTop,
		width: node.offsetWidth,
		height: node.offsetHeight,
	};
}
export function paintRect(node: HTMLElement, r: Rect) {
	Object.assign(node.style, {
		left: `${r.x}px`,
		top: `${r.y}px`,
		width: `${r.width}px`,
		height: `${r.height}px`,
	});
}
