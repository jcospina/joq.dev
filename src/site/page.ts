import { readAppRegistry } from "../apps/registry-data";
import type { AppDefinition } from "../apps/types";
import { createRegistry } from "../lib/desktop";
import { query } from "./dom";
import { author, basicSchema, canonicalPath, origin, pageTitle } from "./seo/meta";

export const registry = createRegistry(readAppRegistry(query("#app-registry").textContent ?? "[]"));
// The build wrote a richer head for the page that loaded, and rendering crawlers read it after boot.
let metadataPath = location.pathname;
export function updateMetadata(active: AppDefinition | undefined) {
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
	document.title = pageTitle(app);
	const description = app?.description ?? registry.get("/about/")?.description ?? "";
	const url = new URL(canonicalPath(path), origin).href;
	query<HTMLMetaElement>('meta[name="description"]').content = description;
	query<HTMLMetaElement>('meta[property="og:type"]').content =
		app?.kind === "article" ? "article" : "website";
	query<HTMLMetaElement>('meta[property="og:title"]').content = app?.title ?? author.name;
	query<HTMLMetaElement>('meta[property="og:description"]').content = description;
	query<HTMLLinkElement>('link[rel="canonical"]').href = url;
	query<HTMLMetaElement>('meta[property="og:url"]').content = url;
	// Only the build knows each page's preview image, dates and Markdown copy; drop rather than mislead.
	for (const stale of document.head.querySelectorAll(
		'meta[property^="og:image"], meta[property^="article:"], link[type="text/markdown"]',
	)) {
		stale.remove();
	}
	query("[data-page-schema]").textContent = JSON.stringify(basicSchema(app, description, url));
}
