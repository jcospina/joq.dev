import { createRegistry } from "../../lib/desktop";
import { createDesktop, createHTMLLoader } from "../../lib/desktop/browser";
import { mountApp } from "../apps/mount-app";
import type { AppDefinition } from "../apps/types";
import { query } from "../dom";
import { mountIllumination } from "./appearance/illumination";
import { mountLight } from "./appearance/light";
import { mountDock } from "./dock";
import { mountScene } from "./scene";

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
document.documentElement.classList.add("desktop-ready");
const desktop = createDesktop({
	root: world,
	desktop: area,
	tasks: query("#tasks"),
	launcher: query("#launcher"),
	toggle: query<HTMLButtonElement>("#launcher-toggle"),
	status: query("#desktop-status"),
	showDesktop: query("[data-show-scene]"),
	apps: [...registry.values()],
	initialPath: area.dataset.initialPath,
	initialWindow: query("[data-window]", area),
	windowTemplate: query<HTMLTemplateElement>("#window-template"),
	history: true,
	load: createHTMLLoader(document),
	onActiveChange: (app) => metadata(app ? registry.get(app.path) : undefined),
	mount: (node, app) => {
		const resource = registry.get(app.path);
		if (resource) return mountApp(node, resource);
	},
});
const cleanups = [
	mountLight(world),
	mountIllumination(world),
	mountDock(world, desktop, [...registry.values()]),
	mountScene(world, desktop),
];
window.addEventListener("pagehide", (event) => {
	// A bfcache document resumes with its original listeners and state.
	if (event.persisted) return;
	for (const cleanup of cleanups) cleanup();
	desktop.destroy();
});
