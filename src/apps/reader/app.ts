import { getPublishedArticles } from "../../site/publishing/articles";
import type { AppModule } from "../types";

export default {
	frame: "window-article",
	async resources() {
		return (await getPublishedArticles()).map((article) => ({
			id: `article-${article.id}`,
			path: `/blog/${article.id}/`,
			title: article.data.title,
			showWindowTitle: false,
			description: article.data.description,
			published: article.data.published.toISOString(),
			contentId: article.id,
			kind: "article" as const,
			icon: "document",
		}));
	},
} satisfies AppModule;
