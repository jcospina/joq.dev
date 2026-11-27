import { query } from "../dom";
import "./size-readout.css";

/**
 * Development aid: a small readout on the desktop that measures the active window while it is
 * moved, resized or maximized. It shows the window's outer size, the width of its pane (the
 * `app` container every app sizes against) and the --pane-inset that width resolves to.
 * client.ts mounts it only in dev builds, so it never ships.
 */
export function mountSizeReadout(world: HTMLElement): () => void {
	const area = query("#desktop", world);
	const readout = document.createElement("div");
	readout.className = "size-readout";
	readout.setAttribute("aria-hidden", "true");
	const windowSize = document.createElement("strong");
	const paneSize = document.createElement("span");
	readout.append(windowSize, paneSize);
	world.append(readout);

	let target: HTMLElement | null = null;
	function render() {
		const pane = target?.querySelector<HTMLElement>(".window-content");
		readout.hidden = !(target && pane);
		if (!(target && pane)) {
			return;
		}
		const child = pane.firstElementChild;
		const inset = child && getComputedStyle(child).getPropertyValue("--pane-inset").trim();
		windowSize.textContent = `${target.offsetWidth} × ${target.offsetHeight}`;
		const rounded = inset && Math.round(Number.parseFloat(inset) * 10) / 10;
		paneSize.textContent = `pane ${pane.clientWidth}${rounded ? ` · inset ${rounded}` : ""}`;
	}

	// Pointer resizes repaint the window's inline size every frame without telling the desktop,
	// so the readout follows the active window and its pane with a ResizeObserver.
	const sizes = new ResizeObserver(render);
	function follow() {
		const active = area.querySelector<HTMLElement>(".window.active");
		if (active !== target) {
			sizes.disconnect();
			target = active;
			for (const node of [target, target?.querySelector(".window-content")]) {
				if (node) {
					sizes.observe(node);
				}
			}
		}
		render();
	}
	const activation = new MutationObserver(follow);
	activation.observe(area, { subtree: true, childList: true, attributeFilter: ["class"] });
	follow();

	return () => {
		activation.disconnect();
		sizes.disconnect();
		readout.remove();
	};
}
