import type { Resource } from "../../apps/types";

export const origin = "https://joq.dev";
export const siteName = "joq.dev";
export const author = { "@type": "Person", name: "Juan Camilo Ospina", url: `${origin}/` };

/** The home page shows the About window, so /about/ points search engines at the home page. */
export function canonicalPath(path: string) {
	return path === "/about/" ? "/" : path;
}

/** Home has no app: it is the site, introduced by its author's name. */
export function pageTitle(app: Pick<Resource, "title"> | undefined) {
	return `${app?.title ?? author.name} — ${siteName}`;
}

export function basicSchema(app: Resource | undefined, description: string, url: string) {
	return {
		"@context": "https://schema.org",
		"@type": app?.kind === "article" ? "Article" : "WebPage",
		...(app?.kind === "article" ? { headline: app.title } : { name: pageTitle(app) }),
		description,
		url,
		...(app?.published ? { datePublished: app.published.slice(0, 10) } : {}),
		author,
	};
}
