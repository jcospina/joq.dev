import { readAppRegistry } from "../apps/registry-data";
import type { AppDefinition } from "../apps/types";
import { createRegistry } from "../lib/desktop";
import { query } from "./dom";

export const registry = createRegistry(readAppRegistry(query("#app-registry").textContent ?? "[]"));
let metadataPath: string | undefined;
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
