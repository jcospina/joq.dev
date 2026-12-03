import { z } from "astro/zod";

const today = () => {
	const now = new Date();
	return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
};

export const articleSchema = z
	.object({
		title: z.string().trim().min(1),
		description: z.string().trim().min(1),
		// Only uncommitted articles lack a date: scripts/check-articles.mjs stamps it at commit.
		published: z.union([z.iso.date(), z.date()]).pipe(z.coerce.date()).default(today),
		// Set by hand after a substantive revision: feeds dateModified and the sitemap's lastmod.
		updated: z.union([z.iso.date(), z.date()]).pipe(z.coerce.date()).optional(),
		draft: z.boolean().default(true),
		tags: z.array(z.string().trim().min(1)).default([]),
	})
	.strict();

export function articleId(entry: string) {
	const id = entry.replace(/\.md$/, "");
	if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
		throw new Error(`${entry}: article filenames must use lowercase words separated by hyphens`);
	}
	return id;
}
