import type { MountToolbar } from "../../apps/types";
import { query } from "../dom";

export function mountAppContext(world: HTMLElement) {
	const bar = query("[data-desk-context]", world);
	const slot = query("[data-app-slot]", bar);
	const name = query("[data-app-name]", bar);
	const host = { slot, narrow: matchMedia("(max-width: 1050px)") };
	const windows = new Map<string, { title: string; mountToolbar: MountToolbar | undefined }>();
	let active: string | null = null;
	let release: (() => void) | undefined;

	function render() {
		release?.();
		release = undefined;
		slot.replaceChildren();
		const owner = active === null ? undefined : windows.get(active);
		const title = owner?.title ?? "";
		name.textContent = title;
		name.title = title;
		bar.hidden = !owner;
		slot.setAttribute("aria-label", owner ? `${title} controls` : "Active application");
		release = owner?.mountToolbar?.(host);
	}

	return {
		activate(id: string | null) {
			if (active !== id) {
				active = id;
				render();
			}
		},
		register(id: string, title: string, mountToolbar?: MountToolbar) {
			windows.set(id, { title, mountToolbar });
			if (id === active) {
				render();
			}
			return () => {
				windows.delete(id);
				if (id === active) {
					render();
				}
			};
		},
	};
}
