import { getCollection } from "astro:content";

/** One publication filter for routes, listings, sitemap and serialized resource metadata. */
export async function getPublishedArticles() {
	const entries = await getCollection("articles", ({ data }) => !data.draft);
	return entries.sort(
		(a, b) => b.data.published.getTime() - a.data.published.getTime() || a.id.localeCompare(b.id),
	);
}
