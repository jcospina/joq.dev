import { bindSingleSelect } from "../../components/controls/single-select";
import type { createDesktop } from "../../lib/desktop/browser";
import { query } from "../dom";
import { registry } from "../page";

export function mountDock(world: HTMLElement, desktop: ReturnType<typeof createDesktop>) {
	const abort = new AbortController();
	const { signal } = abort;
	const group = query(".dock-destinations", world);
	const buttons = [...group.querySelectorAll<HTMLElement>("[data-open]")];
	const select = bindSingleSelect(group, signal);
	function syncSelection(activePath: string | undefined) {
		const app = activePath && registry.get(activePath);
		let selected = buttons.find((button) => button.dataset.open === activePath);
		group.querySelector("[aria-description]")?.removeAttribute("aria-description");
		if (app && (app.kind === "article" || app.experiment)) {
			const section = app.kind === "article" ? "writing" : "experiments";
			selected = buttons.find((button) => button.dataset.app === section);
			selected?.setAttribute("aria-description", `Current section. Active window is ${app.title}.`);
		}
		select(selected);
	}
	function sync() {
		const { windows, active } = desktop.getState();
		const opened = new Set(windows.map((win) => win.path));
		for (const button of buttons) {
			const running = opened.has(button.dataset.open ?? "");
			button.toggleAttribute("data-running", running);
			button.setAttribute("aria-label", `${running ? "Focus" : "Open"} ${button.dataset.name}`);
		}
		syncSelection(windows.find((win) => win.id === active)?.path);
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
