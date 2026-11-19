import { z } from "astro/zod";

export const articleSchema = z
	.object({
		title: z.string().trim().min(1),
		description: z.string().trim().min(1),
		published: z.union([z.iso.date(), z.date()]).pipe(z.coerce.date()),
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
