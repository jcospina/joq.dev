import { registry } from "../apps/catalog";
import { getPublishedArticles } from "../site/publishing/articles";
import { rss } from "../site/seo/feeds";

export async function GET() {
	const blog = registry.get("/blog/");
	if (!blog) {
		throw new Error("The feed describes the blog app, which is missing");
	}
	return new Response(rss(blog, await getPublishedArticles()), {
		headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
	});
}
