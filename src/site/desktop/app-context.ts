import { query } from "../dom";
import { showAppActions } from "./app-actions";

export function mountAppContext(world: HTMLElement) {
	const desktop = query("#desktop", world);
	const bar = query("[data-desk-context]", world);
	const slot = query("[data-app-slot]", bar);
	const name = query("[data-app-name]", bar);
	let owner: HTMLElement | null = null;
	let release: (() => void) | undefined;
	function sync() {
		const next = desktop.querySelector<HTMLElement>(
			':scope > .window.active:not([inert],[data-client-state="loading"],[data-load-error])',
		);
		if (owner === next) {
			return;
		}
		release?.();
		owner = next;
		const reader = next?.matches(".window-article");
		const label = reader ? "Reader" : (next?.dataset.title ?? "");
		name.textContent = label;
		bar.hidden = !next;
		slot.setAttribute("aria-label", `${label} controls`);
		release = next?.matches(".window-wallpaper") ? showAppActions(next, slot) : undefined;
	}
	const observer = new MutationObserver((records) => {
		if (
			records.some((record) => record.target === desktop || record.target.parentElement === desktop)
		) {
			sync();
		}
	});
	observer.observe(desktop, {
		subtree: true,
		childList: true,
		attributes: true,
		attributeFilter: ["class", "inert", "data-client-state"],
	});
	sync();
	return () => {
		observer.disconnect();
		release?.();
		bar.hidden = true;
	};
}
