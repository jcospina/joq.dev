import { showAppActions } from "../../site/desktop/app-actions";
import { mountWallpaperMobile } from "../../site/wallpaper/mobile";
import type { MountedApp } from "../types";
import { Studio } from "./studio/studio";

export function mount(node: HTMLElement): MountedApp {
	const studio = new Studio(node);
	const mobile = mountWallpaperMobile(node);
	return {
		mountToolbar: ({ slot }) => showAppActions(node, slot),
		destroy: () => {
			mobile();
			studio.destroy();
		},
	};
}
