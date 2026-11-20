import "../../components/controls/dropdown";
import { mountApp } from "../../apps/mount-app";
import { readAppRegistry } from "../../apps/registry-data";
import type { AppDefinition } from "../../apps/types";
import { createRegistry } from "../../lib/desktop";
import { createDesktop, createHTMLLoader } from "../../lib/desktop/browser";
import { query } from "../dom";
import { mountAfterglow } from "./appearance/afterglow";
import { mountIllumination } from "./appearance/illumination";
import { mountLight } from "./appearance/light";
import { mountWindowMotion } from "./appearance/window-motion";
import { mountClock } from "./clock";
import { mountDock } from "./dock";
import { layoutKey, windowPreferences } from "./preferences";
import { mountWallpaper } from "./wallpaper/live";

const registry = createRegistry(readAppRegistry(query("#app-registry").textContent ?? "[]"));
let metadataPath: string | undefined;
function metadata(active: AppDefinition | undefined) {
	const app = location.pathname === "/" ? undefined : active;
	const path = app?.path ?? "/";
	if (metadataPath === path) {
		return;
	}
	metadataPath = path;
	const statusRobots = document.head.querySelector("meta[data-status-robots]");
	if (app?.kind !== "status") {
		statusRobots?.remove();
	} else if (!statusRobots) {
		document.head.insertAdjacentHTML(
			"beforeend",
			'<meta name="robots" content="noindex" data-status-robots>',
		);
	}
	document.title = app ? `${app.title} — joq.dev` : "Juan’s desktop — joq.dev";
	const description = app?.description ?? registry.get("/about/")?.description ?? "";
	query<HTMLMetaElement>('meta[name="description"]').content = description;
	query<HTMLMetaElement>('meta[property="og:title"]').content = document.title;
	query<HTMLMetaElement>('meta[property="og:description"]').content = description;
	const url = `https://joq.dev${app?.path ?? "/"}`;
	query<HTMLLinkElement>('link[rel="canonical"]').href = url;
	query<HTMLMetaElement>('meta[property="og:url"]').content = url;
	query("[data-page-schema]").textContent = JSON.stringify({
		"@context": "https://schema.org",
		"@type": app?.kind === "article" ? "Article" : "WebPage",
		headline: app?.title ?? document.title,
		datePublished: app?.published,
		description,
		url,
		author: { "@type": "Person", name: "Juan Camilo Ospina" },
	});
}

export function mountSiteDesktop() {
	const world = query(".world");
	const area = query("#desktop");
	const ownsNavigation = !area.hasAttribute("data-workspace");
	const motion = mountWindowMotion(world);
	const initialPath = area.dataset.initialPath;
	const requestedPath = ownsNavigation && location.pathname !== "/" ? initialPath : undefined;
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
						metadata(app && registry.get(app.path)),
				}
			: {}),
		mount: (node, app) => {
			const resource = registry.get(app.path);
			return resource && mountApp(node, resource);
		},
	});
	mountEffects(world, motion, desktop, stopWallpaper);
	return desktop;
}

function mountEffects(
	world: HTMLElement,
	motion: ReturnType<typeof mountWindowMotion>,
	desktop: ReturnType<typeof createDesktop>,
	stopWallpaper: (() => void) | null,
) {
	const cleanups: Array<() => void> = [
		motion.destroy,
		mountLight(world),
		mountAfterglow(world),
		mountDock(world, desktop),
		mountClock(query<HTMLTimeElement>("#clock", world)),
	];
	if (stopWallpaper) {
		cleanups.push(stopWallpaper);
	}
	const html = document.documentElement;
	html.dataset.desktopMounting = "";
	void desktop.ready.then(() => {
		cleanups.push(mountIllumination(world));
		html.classList.add("desktop-ready");
		delete html.dataset.desktopStart;
		delete html.dataset.desktopMounting;
	});
	window.addEventListener("pagehide", (event) => {
		// A bfcache document resumes with its original listeners and state.
		if (event.persisted) {
			return;
		}
		for (const cleanup of cleanups) {
			cleanup();
		}
		desktop.destroy();
	});
}
