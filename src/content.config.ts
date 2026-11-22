import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { articleId, articleSchema } from "./site/publishing/schema";

export const collections = {
	articles: defineCollection({
		loader: glob({
			pattern: "*.md",
			base: "./src/content/articles",
			generateId: ({ entry }) => articleId(entry),
		}),
		schema: ({ image }) =>
			articleSchema.extend({
				hero: z
					.object({
						src: image(),
						alt: z.string().trim().min(1),
						caption: z.string().trim().min(1),
						credit: z.string().trim().min(1),
						source: z.url(),
					})
					.optional(),
			}),
	}),
};
