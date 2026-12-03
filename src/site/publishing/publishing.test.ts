// @vitest-environment node
import { markdownToHtml } from "satteri";
import { expect, test } from "vitest";
import { attachFootnoteRefs } from "./footnote-refs";
import { inlineFootnotes } from "./inline-footnotes";
import { articleId, articleSchema } from "./schema";

test("frontmatter refuses impossible dates, empty titles and unknown fields", () => {
	const data = { title: "A title", description: "A description", published: "2026-11-16" };
	expect(articleSchema.parse(data).draft).toBe(true);
	for (const invalid of [
		{ published: null },
		{ published: "2026-02-31" },
		{ published: "yesterday" },
		{ title: "" },
		{ slug: "duplicate" },
	]) {
		expect(articleSchema.safeParse({ ...data, ...invalid }).success, JSON.stringify(invalid)).toBe(
			false,
		);
	}
});

test("article filenames must be lowercase words separated by hyphens", () => {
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
