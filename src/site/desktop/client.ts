import { mountApp } from "../../apps/mount-app";
import { createDesktop, createHTMLLoader } from "../../lib/desktop/browser";
import { mountIllumination } from "../appearance/illumination";
import { query } from "../dom";
import { keepLabLinks } from "../lab";
import { registry, updateMetadata } from "../page";
import { mountWallpaper } from "../wallpaper/live";
import { mountAppContext } from "./app-context";
import { mountFrameSheen } from "./appearance/frame-sheen";
import { mountGlassRim } from "./appearance/glass-rim/mount";
import { mountLightSlider } from "./appearance/light-slider";
import { mountWindowMotion } from "./appearance/window-motion";
import { mountClock } from "./clock";
import { mountDock } from "./dock";
import { layoutKey, windowPreferences } from "./preferences";
import { mountWindowFrame } from "./window-frame";

export function mount(world: HTMLElement, area: HTMLElement) {
	const motion = mountWindowMotion(world);
	const initialPath = area.dataset.initialPath;
	const requestedPath = location.pathname === "/" ? undefined : initialPath;
	const wallpaper = world.querySelector<HTMLCanvasElement>("[data-default-wallpaper]");
	const stopWallpaper = wallpaper && mountWallpaper(wallpaper);
	const context = mountAppContext(world);
	const preferences = windowPreferences(layoutKey, (path) => registry.has(path), requestedPath);
	const lab = document.documentElement.hasAttribute("data-lab");
	const desktop = createDesktop({
		...preferences,
		onStateChange(state) {
			context.activate(state.active);
			preferences.onStateChange(state);
		},
		animateWindow: motion.animateWindow,
		root: world,
		desktop: area,
		tasks: query("#tasks"),
		focusFallback: world.querySelector<HTMLElement>(".desktop-dock [data-open]") ?? area,
		status: query("#desktop-status"),
		apps: [...registry.values()],
		...(initialPath === undefined ? {} : { initialPath }),
		initialWindow: query("[data-window]", area),
		windowTemplate: query<HTMLTemplateElement>("#window-template"),
		errorTemplate: query<HTMLTemplateElement>("#window-error-template"),
		history: true,
		historySearch: lab ? "?lab=true" : "",
		load: createHTMLLoader(document),
		onActiveChange: (app) => updateMetadata(app && registry.get(app.path)),
		mount: (node, app) => {
			for (const edge of ["n", "ne", "e", "s", "sw", "w", "nw"]) {
				const handle = node.ownerDocument.createElement("span");
				handle.dataset.resize = edge;
				node.append(handle);
			}
			keepLabLinks(node);
			// Every window, including loading and error windows, goes full screen the same way.
			const stopFrame = mountWindowFrame(node);
			const resource = registry.get(app.path);
			const id = node.dataset.instance;
			const stopApp =
				id && resource
					? mountApp(node, resource, (toolbar) => context.register(id, resource.title, toolbar))
					: undefined;
			return () => {
				stopApp?.();
				stopFrame();
			};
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
		mountLightSlider(world),
		mountFrameSheen(world),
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
		// The glass rim is decoration: it starts once the desktop is usable and the page idles.
		cleanups.push(mountGlassRim(world));
		if (import.meta.env.DEV) {
			// Development aid: measures the active window while it is resized. Dropped from builds.
			void import("./size-readout").then(({ mountSizeReadout }) => {
				if (!disposed) {
					cleanups.push(mountSizeReadout(world));
				}
			});
		}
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
