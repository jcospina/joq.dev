import { mountApp } from "../../apps/mount-app";
import { createDesktop, createHTMLLoader } from "../../lib/desktop/browser";
import { mountIllumination } from "../appearance/illumination";
import { query } from "../dom";
import { registry, updateMetadata } from "../page";
import { mountWallpaper } from "../wallpaper/live";
import { mountAppContext } from "./app-context";
import { mountAfterglow } from "./appearance/afterglow";
import { mountLightSlider } from "./appearance/light-slider";
import { mountWindowMotion } from "./appearance/window-motion";
import { mountClock } from "./clock";
import { mountDock } from "./dock";
import { layoutKey, windowPreferences } from "./preferences";

export function mount(world: HTMLElement, area: HTMLElement) {
	const ownsNavigation = !area.hasAttribute("data-workspace");
	const motion = mountWindowMotion(world);
	const initialPath = area.dataset.initialPath;
	const requestedPath =
		(ownsNavigation && location.pathname !== "/") || location.pathname === initialPath
			? initialPath
			: undefined;
	const wallpaper = world.querySelector<HTMLCanvasElement>("[data-default-wallpaper]");
	const stopWallpaper = wallpaper && mountWallpaper(wallpaper);
	const desktop = createDesktop({
		...windowPreferences(layoutKey(!ownsNavigation), (path) => registry.has(path), requestedPath),
		animateWindow: motion.animateWindow,
		root: world,
		desktop: area,
		tasks: query("#tasks"),
		focusFallback: world.querySelector<HTMLElement>(".tide-dock [data-open]") ?? area,
		status: query("#desktop-status"),
		apps: [...registry.values()],
		...(initialPath === undefined ? {} : { initialPath }),
		initialWindow: query("[data-window]", area),
		windowTemplate: query<HTMLTemplateElement>("#window-template"),
		errorTemplate: query<HTMLTemplateElement>("#window-error-template"),
		history: ownsNavigation,
		load: createHTMLLoader(document),
		...(ownsNavigation
			? {
					onActiveChange: (app: { path: string } | undefined) =>
						updateMetadata(app && registry.get(app.path)),
				}
			: {}),
		mount: (node, app) => {
			const resource = registry.get(app.path);
			return resource && mountApp(node, resource);
		},
	});
	return mountEffects(world, motion, desktop, stopWallpaper);
}

function mountEffects(
	world: HTMLElement,
	motion: ReturnType<typeof mountWindowMotion>,
	desktop: ReturnType<typeof createDesktop>,
	stopWallpaper: (() => void) | null,
) {
	const cleanups: Array<() => void> = [
		motion.destroy,
		mountAppContext(world),
		mountLightSlider(world),
		mountAfterglow(world),
		mountDock(world, desktop),
		mountClock(query<HTMLTimeElement>("#clock", world)),
	];
	if (stopWallpaper) {
		cleanups.push(stopWallpaper);
	}
	const html = document.documentElement;
	let disposed = false;
	void desktop.ready.then(() => {
		if (disposed) {
			return;
		}
		cleanups.push(mountIllumination(world));
		html.classList.add("desktop-ready");
		delete html.dataset.desktopStart;
		delete html.dataset.desktopMounting;
	});
	return () => {
		disposed = true;
		for (const cleanup of cleanups) {
			cleanup();
		}
		desktop.destroy();
	};
}
