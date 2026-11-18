import { mountApp } from "../../apps/mount-app";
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
import { drawToFit } from "./wallpaper/draw";
import { defaults as wallpaperSettings } from "./wallpaper/settings";

const registry = createRegistry(
	JSON.parse(query("#app-registry").textContent ?? "[]") as AppDefinition[],
);
let metadataPath: string | undefined;
function metadata(app: AppDefinition | undefined) {
	if (location.pathname === "/") app = undefined;
	const path = app?.path ?? "/";
	if (metadataPath === path) return;
	metadataPath = path;
	document.title = app ? `${app.title} — joq.dev` : "Juan’s desktop — joq.dev";
	const description = app?.description ?? "A personal desktop for articles, notes, and small apps.";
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

const world = query(".world");
const area = query("#desktop");
const ownsNavigation = !area.hasAttribute("data-workspace");
const motion = mountWindowMotion(world);
const desktop = createDesktop({
	animateWindow: motion.animateWindow,
	root: world,
	desktop: area,
	tasks: query("#tasks"),
	launcher: query("#launcher"),
	toggle: query<HTMLButtonElement>("#launcher-toggle"),
	status: query("#desktop-status"),
	apps: [...registry.values()],
	initialPath: area.dataset.initialPath,
	initialWindow: query("[data-window]", area),
	windowTemplate: query<HTMLTemplateElement>("#window-template"),
	history: ownsNavigation,
	load: createHTMLLoader(document),
	onActiveChange: ownsNavigation
		? (app) => metadata(app ? registry.get(app.path) : undefined)
		: undefined,
	mount: (node, app) => {
		const resource = registry.get(app.path);
		if (resource) return mountApp(node, resource);
	},
});
const cleanups = [
	motion.destroy,
	mountLight(world),
	mountAfterglow(world),
	mountDock(world, desktop, [...registry.values()]),
	mountClock(query<HTMLTimeElement>("#clock", world)),
	mountIllumination(world),
];
const wallpaper = world.querySelector<HTMLCanvasElement>(".desktop-wallpaper");
if (wallpaper) {
	const observer = new ResizeObserver(() => drawToFit(wallpaper, wallpaperSettings));
	observer.observe(wallpaper);
	cleanups.push(() => observer.disconnect());
}
document.documentElement.classList.add("desktop-ready");
window.addEventListener("pagehide", (event) => {
	// A bfcache document resumes with its original listeners and state.
	if (event.persisted) return;
	for (const cleanup of cleanups) cleanup();
	desktop.destroy();
});
