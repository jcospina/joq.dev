import { apps, registry } from "../apps/catalog";
import { getPublishedArticles } from "../site/publishing/articles";
import { llms } from "../site/seo/feeds";

export async function GET() {
	const home = registry.get("/about/");
	if (!home) {
		throw new Error("llms.txt introduces the site with the About app, which is missing");
	}
	return new Response(llms(home, apps, await getPublishedArticles()), {
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
}
