import type { CollectionEntry } from "astro:content";
import type { GetStaticPaths } from "astro";
import { getPublishedArticles } from "../../../site/publishing/articles";
import { markdown } from "../../../site/seo/feeds";

// Agents that want the words without the desktop around them; _headers keeps these out of search.
export const getStaticPaths = (async () =>
	(await getPublishedArticles()).map((article) => ({
		params: { slug: article.id },
		props: { article },
	}))) satisfies GetStaticPaths;

export function GET({ props }: { props: { article: CollectionEntry<"articles"> } }) {
	return new Response(markdown(props.article), {
		headers: { "Content-Type": "text/markdown; charset=utf-8" },
	});
}
