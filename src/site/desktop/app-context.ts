import type { MountToolbar } from "../../apps/types";
import { query } from "../dom";

export function mountAppContext(world: HTMLElement) {
	const slot = query("[data-app-slot]", world);
	// Up to 1280px the dock's labels need the room an inline toolbar takes, so apps fold it into popups.
	const host = { slot, narrow: matchMedia("(max-width: 1280px)") };
	const windows = new Map<string, { title: string; mountToolbar: MountToolbar | undefined }>();
	let active: string | null = null;
	let release: (() => void) | undefined;

	function render() {
		release?.();
		release = undefined;
		slot.replaceChildren();
		const owner = active === null ? undefined : windows.get(active);
		slot.setAttribute("aria-label", owner ? `${owner.title} controls` : "Active application");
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
