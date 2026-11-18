import type { AppDefinition } from "../../apps/types";
import type { createDesktop } from "../../lib/desktop/browser";
import { query } from "../dom";

export function mountDock(
	world: HTMLElement,
	desktop: ReturnType<typeof createDesktop>,
	catalog: AppDefinition[],
) {
	const apps = catalog.filter((app) => app.launcher);
	const abort = new AbortController();
	const activeName = query("[data-active-name]", world);
	const sync = () => {
		const state = desktop.getState();
		for (const app of apps) {
			const btn = query(`[data-app="${app.id}"]`, world);
			const win = state.windows.find((w) => w.path === app.path);
			btn.setAttribute("aria-label", `${win ? "Focus" : "Open"} ${app.title}`);
		}
		const active = state.windows.find((w) => w.id === state.active);
		const title = catalog.find((a) => a.path === active?.path)?.title || "Desktop";
		if (activeName.textContent !== title) activeName.textContent = title;
	};
	const observer = new MutationObserver(sync);
	observer.observe(query(".tasks", world), {
		childList: true,
		subtree: true,
		attributes: true,
	});
	sync();
	world.addEventListener(
		"keydown",
		(e) => {
			if (
				(e.target as Element).closest(".tide-dock") &&
				["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)
			) {
				e.preventDefault();
				const buttons = [...world.querySelectorAll<HTMLElement>(".dock-app:not([hidden])")];
				const target = (e.target as Element).closest<HTMLElement>(".dock-app");
				if (!target) return;
				const i = buttons.indexOf(target);
				const delta = ["ArrowRight", "ArrowDown"].includes(e.key) ? 1 : -1;
				buttons[(i + delta + buttons.length) % buttons.length].focus();
			}
		},
		{ signal: abort.signal },
	);
	return () => {
		observer.disconnect();
		abort.abort();
	};
}
