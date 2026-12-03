// Build-only: the head every route ships, for crawlers and link previews that never run the client.
// The client keeps title, description and canonical current while browsing (src/site/page.ts).
import { getImage } from "astro:assets";
import { type CollectionEntry, getEntry } from "astro:content";
import { portrait } from "../../apps/about/photos/media";
import type { Resource } from "../../apps/types";
import { markdownPath } from "./feeds";
import { author, canonicalPath, origin, pageTitle, siteName } from "./meta";

interface Head {
	title: string;
	ogTitle: string;
	description: string;
	url: string;
	image: { url: string; alt: string };
	article?: { published: string; modified: string; markdown: string };
	schema: object;
}
type Page = Pick<Head, "title" | "description" | "url">;

const person = {
	...author,
	alternateName: "Juan Ospina",
	jobTitle: "Senior fullstack engineer",
	worksFor: { "@type": "Organization", name: "Katapult Labs" },
	sameAs: ["https://github.com/jcospina", "https://linkedin.com/in/jcospinaq"],
};
const card = {
	url: `${origin}/og.jpg`,
	alt: "Juan Camilo Ospina: dad, software engineer, home baker, gamer. joq.dev",
};

const day = (date: Date) => date.toISOString().slice(0, 10);
const absolute = async (options: Parameters<typeof getImage>[0]) =>
	new URL((await getImage(options)).src, origin).href;

async function articleHead(page: Page, entry: CollectionEntry<"articles">): Promise<Head> {
	const { hero, published, updated, tags, title } = entry.data;
	const image = hero
		? {
				url: await absolute({
					src: hero.src,
					width: 1200,
					height: 630,
					fit: "cover",
					format: "jpg",
				}),
				alt: hero.alt,
			}
		: card;
	const article = {
		published: day(published),
		modified: day(updated ?? published),
		markdown: markdownPath(entry),
	};
	return {
		...page,
		ogTitle: title,
		image,
		article,
		schema: {
			"@context": "https://schema.org",
			"@type": "Article",
			headline: title,
			description: page.description,
			url: page.url,
			image: image.url,
			datePublished: article.published,
			dateModified: article.modified,
			inLanguage: "en",
			keywords: tags.join(", "),
			author,
		},
	};
}

async function homeHead(page: Page): Promise<Head> {
	const photo = await absolute({ src: portrait.src, width: 512, format: "jpg" });
	return {
		...page,
		ogTitle: author.name,
		image: card,
		schema: {
			"@context": "https://schema.org",
			"@graph": [
				{ "@type": "WebSite", name: siteName, url: page.url },
				{ "@type": "ProfilePage", url: page.url, mainEntity: { ...person, image: photo } },
			],
		},
	};
}

export async function pageHead(app: Resource, path: string): Promise<Head> {
	const home = path === "/";
	const page = {
		title: pageTitle(home ? undefined : app),
		description: app.description,
		url: new URL(canonicalPath(path), origin).href,
	};
	const entry =
		app.kind === "article" && app.contentId && (await getEntry("articles", app.contentId));
	if (entry) {
		return articleHead(page, entry);
	}
	if (home) {
		return homeHead(page);
	}
	return {
		...page,
		ogTitle: app.title,
		image: card,
		schema: {
			"@context": "https://schema.org",
			"@type": "WebPage",
			name: page.title,
			description: page.description,
			url: page.url,
			author,
		},
	};
}
