// @vitest-environment node
import { markdownToHtml } from "satteri";
import { expect, test } from "vitest";
import { marginNotes } from "./margin-notes.mjs";
import { articleId, articleSchema } from "./schema";

test("frontmatter validates dates and defaults to unpublished", () => {
	const data = { title: "A title", description: "A description", published: "2026-11-16" };
	expect(articleSchema.parse(data).draft).toBe(true);
	expect(articleSchema.safeParse({ ...data, published: null }).success).toBe(false);
	expect(articleSchema.safeParse({ ...data, published: "2026-02-31" }).success).toBe(false);
	expect(articleSchema.safeParse({ ...data, published: "yesterday" }).success).toBe(false);
	expect(articleSchema.safeParse({ ...data, title: "" }).success).toBe(false);
	expect(articleSchema.safeParse({ ...data, slug: "duplicate" }).success).toBe(false);
	expect(articleId("my-article.md")).toBe("my-article");
	expect(() => articleId("My Article.md")).toThrow("My Article.md");
});
test("margin notes preserve rich content and leave other blockquotes and code alone", () => {
	const { html } = markdownToHtml(
		`## Heading

> [!MARGIN]
>
> A **bold** [link](https://example.com).
>
> Second paragraph.

> [!MARGIN]
> A second note.

> Ordinary quotation.

> [!IMPORTANT]
> Not our marker.

\`\`\`md
> [!MARGIN]
\`\`\`
`,
		{ hastPlugins: [marginNotes] },
	);
	expect(html.match(/<aside/g)).toHaveLength(2);
	expect(html).toContain("<strong>bold</strong>");
	expect(html).toContain('href="https://example.com"');
	expect(html).toContain("Second paragraph.");
	expect(html).toContain("A second note.");
	expect(html.match(/<blockquote/g)).toHaveLength(2);
	expect(html).toContain("[!IMPORTANT]");
	expect(html).toContain("&gt; [!MARGIN]");
});
