import { showAppActions } from "../../site/desktop/app-actions";
import type { MountedApp } from "../types";
import { Studio } from "./studio/studio";

export function mount(node: HTMLElement): MountedApp {
	const studio = new Studio(node);
	return {
		mountToolbar: ({ slot }) => showAppActions(node, slot),
		destroy: () => studio.destroy(),
	};
}
