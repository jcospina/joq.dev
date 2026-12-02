import { mountIllumination } from "../appearance/illumination";
import { mountThemeToggle } from "../appearance/theme-toggle";
import { query } from "../dom";
import { registry, updateMetadata } from "../page";
import { mountWallpaper, setWallpaperOccluded } from "../wallpaper/live";
import { mountMobileMenu } from "./menu";
import { mountMobileNavigation } from "./navigation";

export function mount(world: HTMLElement, area: HTMLElement) {
	const html = document.documentElement;
	const wallpaper = query<HTMLCanvasElement>("[data-default-wallpaper]", world);
	// Cold-loading straight into a full-screen app that hides the background: skip its first
	// paint (it is invisible there) before mountWallpaper runs.
	if (registry.get(area.dataset.initialPath ?? "")?.occludesWallpaper) {
		setWallpaperOccluded(wallpaper, true);
	}
	const cleanups = [
		mountWallpaper(wallpaper),
		mountThemeToggle(world),
		mountMobileMenu(world),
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
