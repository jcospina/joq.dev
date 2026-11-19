import type { createDesktop } from "../../lib/desktop/browser";
import { query } from "../dom";

export function mountDock(world: HTMLElement, desktop: ReturnType<typeof createDesktop>) {
	const abort = new AbortController();
	const { signal } = abort;
	function sync() {
		const { windows, active } = desktop.getState();
		const activePath = windows.find((win) => win.id === active)?.path;
		const opened = new Set(windows.map((win) => win.path));
		for (const button of world.querySelectorAll<HTMLElement>(".tide-dock .dock-app[data-open]")) {
			const path = button.dataset.open ?? "";
			const running = opened.has(path);
			button.toggleAttribute("data-running", running);
			button.setAttribute("aria-current", String(path === activePath));
			button.setAttribute("aria-label", `${running ? "Focus" : "Open"} ${button.dataset.name}`);
		}
	}
	world.addEventListener("keydown", moveFocus, { signal });
	const observer = new MutationObserver(sync);
	observer.observe(query("#tasks", world), {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ["aria-pressed"],
	});
	sync();
	return () => {
		observer.disconnect();
		abort.abort();
	};
}

function moveFocus(event: KeyboardEvent) {
	const target =
		event.target instanceof Element ? event.target.closest<HTMLElement>(".dock-app") : null;
	const bar = target?.closest(".tide-dock");
	if (!bar || !target) {
		return;
	}
	const buttons = [...bar.querySelectorAll<HTMLElement>(".dock-app")];
	const index = buttons.indexOf(target);
	const moves: Record<string, number> = {
		ArrowRight: 1,
		ArrowDown: 1,
		ArrowLeft: -1,
		ArrowUp: -1,
		Home: -index,
		End: buttons.length - 1 - index,
	};
	const delta = moves[event.key];
	if (delta !== undefined) {
		event.preventDefault();
		buttons[(index + delta + buttons.length) % buttons.length]?.focus();
	}
}
