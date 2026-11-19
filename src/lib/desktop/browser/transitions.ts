import type { DesktopOptions, WindowChange } from "./types";

/** State commits synchronously. Only the final DOM removal waits for motion. */
export function createTransitions(animate: DesktopOptions["animateWindow"]) {
	const running = new Map<HTMLElement, () => void>();

	function finish(node: HTMLElement) {
		running.get(node)?.();
	}

	function play(node: HTMLElement, change: WindowChange | undefined, complete?: () => void) {
		finish(node);
		const animation = change && animate?.(node, change);
		if (!animation) {
			complete?.();
			return;
		}
		const settle = () => {
			if (running.get(node) !== settle) {
				return;
			}
			running.delete(node);
			animation.cancel();
			complete?.();
		};
		running.set(node, settle);
		animation.finished.then(settle, settle);
	}

	return {
		finish,
		show(node: HTMLElement, withMotion: boolean) {
			finish(node);
			node.inert = false;
			node.hidden = false;
			if (withMotion) {
				play(node, "open");
			}
		},
		remove(node: HTMLElement, withMotion: boolean) {
			finish(node);
			node.inert = true;
			play(node, withMotion && !node.hidden ? "close" : undefined, () => node.remove());
		},
		resize(node: HTMLElement, from: DOMRect) {
			play(node, { from });
		},
		finishAll() {
			for (const settle of running.values()) {
				settle();
			}
		},
	};
}
