import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { articleId, articleSchema } from "./site/publishing/schema";

export const collections = {
	articles: defineCollection({
		loader: glob({
			pattern: "*.md",
			base: "./src/content/articles",
			generateId: ({ entry }) => articleId(entry),
		}),
		schema: articleSchema,
	}),
};
