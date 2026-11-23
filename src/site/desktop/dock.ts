import { bindSingleSelect } from "../../components/controls/single-select";
import type { createDesktop } from "../../lib/desktop/browser";
import { query } from "../dom";

export function mountDock(world: HTMLElement, desktop: ReturnType<typeof createDesktop>) {
	const abort = new AbortController();
	const { signal } = abort;
	const group = query(".dock-destinations", world);
	const select = bindSingleSelect(group, signal);
	query(".dock-reveal", world).addEventListener(
		"click",
		() => query(".desktop-dock .dock-app", world).focus({ preventScroll: true }),
		{ signal },
	);
	function sync() {
		const { windows, active } = desktop.getState();
		const activePath = windows.find((win) => win.id === active)?.path;
		const opened = new Set(windows.map((win) => win.path));
		let selected: HTMLElement | undefined;
		for (const button of group.querySelectorAll<HTMLElement>("[data-open]")) {
			const path = button.dataset.open ?? "";
			const running = opened.has(path);
			if (path === activePath) {
				selected = button;
			}
			button.toggleAttribute("data-running", running);
			button.setAttribute("aria-label", `${running ? "Focus" : "Open"} ${button.dataset.name}`);
		}
		select(selected);
	}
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
