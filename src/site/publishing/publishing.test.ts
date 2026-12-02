// @vitest-environment node
import { markdownToHtml } from "satteri";
import { expect, test } from "vitest";
import { attachFootnoteRefs } from "./footnote-refs";
import { inlineFootnotes } from "./inline-footnotes";
import { articleId, articleSchema } from "./schema";

test("frontmatter validates dates and defaults to unpublished", () => {
	const undated = { title: "A title", description: "A description" };
	const data = { ...undated, published: "2026-11-16" };
	const now = new Date();
	expect(articleSchema.parse(undated).published).toEqual(
		new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())),
	);
	expect(articleSchema.parse(data).draft).toBe(true);
	expect(articleSchema.safeParse({ ...data, published: null }).success).toBe(false);
	expect(articleSchema.safeParse({ ...data, published: "2026-02-31" }).success).toBe(false);
	expect(articleSchema.safeParse({ ...data, published: "yesterday" }).success).toBe(false);
	expect(articleSchema.safeParse({ ...data, title: "" }).success).toBe(false);
	expect(articleSchema.safeParse({ ...data, slug: "duplicate" }).success).toBe(false);
	expect(articleId("my-article.md")).toBe("my-article");
	expect(() => articleId("My Article.md")).toThrow("My Article.md");
});
const render = (markdown: string) =>
	markdownToHtml(markdown, { mdastPlugins: [inlineFootnotes, attachFootnoteRefs] }).html;

test("inline footnotes keep rich content and number alongside labeled ones", () => {
	const html = render(
		"Inline^[A **bold** [link](https://example.com) with [brackets].], labeled[^a] and *in ^[emphasis]*.\n\n[^a]: Labeled.",
	);
	expect(html.match(/data-footnote-ref/g)).toHaveLength(3);
	expect(html.match(/<li id=/g)).toHaveLength(3);
	expect(html).toContain("<strong>bold</strong>");
	expect(html).toContain('href="https://example.com"');
	expect(html).toContain("with [brackets].");
	expect(html.indexOf('id="user-content-fn-inline-1"')).toBeLessThan(
		html.indexOf('id="user-content-fn-a"'),
	);
	expect(html.indexOf('id="user-content-fn-a"')).toBeLessThan(
		html.indexOf('id="user-content-fn-inline-2"'),
	);
});

test("inline footnote syntax stays literal when unclosed, empty or in code", () => {
	const html = render("Unclosed ^[note, empty ^[] and `^[code]`.\n\n```md\n^[fenced]\n```");
	expect(html).not.toContain("data-footnotes");
	expect(html).toContain("Unclosed ^[note, empty ^[] and <code>^[code]</code>.");
	expect(html).toContain("^[fenced]");
	expect(render("Plain article.")).not.toContain("footnotes");
});

test("footnote numbers attach to the word before them", () => {
	const html = render(
		"Read [^a] and took\n[^b] then **bold** [^a] and inline ^[note] ending.\n\n[^a]: A.\n\n[^b]: B.",
	);
	expect(html).toMatch(/Read<sup>.*?<\/sup> and took<sup>/);
	expect(html).toMatch(/<\/strong><sup>.*?<\/sup> and inline<sup>/);
	expect(html).not.toMatch(/\s<sup>/);
});
