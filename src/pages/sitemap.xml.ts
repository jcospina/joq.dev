import { apps } from "../apps/catalog";
import { getPublishedArticles } from "../site/publishing/articles";
import { sitemap } from "../site/seo/feeds";

export async function GET() {
	return new Response(sitemap(apps, await getPublishedArticles()), {
		headers: { "Content-Type": "application/xml" },
	});
}
