import { mountIllumination } from "../appearance/illumination";
import { query } from "../dom";
import { registry, updateMetadata } from "../page";
import { mountWallpaper } from "../wallpaper/live";
import { mountMobileNavigation } from "./navigation";
import { mountThemeToggle } from "./theme-toggle";

export function mount(world: HTMLElement, area: HTMLElement) {
	const html = document.documentElement;
	const wallpaper = query<HTMLCanvasElement>("[data-default-wallpaper]", world);
	const cleanups = [
		mountWallpaper(wallpaper),
		mountThemeToggle(world),
		mountMobileNavigation(area, registry, updateMetadata),
	];
	world.setAttribute("aria-label", "Personal site");
	area.removeAttribute("aria-describedby");
	html.classList.add("mobile-ready");
	delete html.dataset.desktopMounting;
	delete html.dataset.desktopStart;
	cleanups.push(mountIllumination(world, wallpaper));
	return () => {
		for (const cleanup of cleanups) {
			cleanup();
		}
	};
}
