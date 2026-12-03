import { expect, test } from "vitest";
import { llms, rss, sitemap } from "./feeds";

const article = (
	id: string,
	data: { title?: string; published?: string; updated?: string } = {},
) => ({
	id,
	data: {
		title: data.title ?? "A title",
		description: "A summary",
		published: new Date(data.published ?? "2026-11-02"),
		...(data.updated ? { updated: new Date(data.updated) } : {}),
		tags: [],
	},
});
const page = (path: string, extra: { kind?: "article" | "status"; contentId?: string } = {}) => ({
	path,
	title: path,
	description: `About ${path}`,
	...extra,
});

test("feeds stay valid XML when titles carry markup characters", () => {
	const title = `Tom & Jerry's <script> "quotes"`;
	const xml = rss({ description: "Notes & essays" }, [article("tricky", { title })]);
	const doc = new DOMParser().parseFromString(xml, "application/xml");
	expect(doc.querySelector("parsererror")).toBeNull();
	expect(doc.querySelector("item > title")?.textContent).toBe(title);
	expect(doc.querySelector("channel > description")?.textContent).toBe("Notes & essays");
});

test("the sitemap lists each indexable page once and dates articles by their last revision", () => {
	const pages = [
		page("/about/"),
		page("/blog/"),
		page("/status/404/", { kind: "status" }),
		page("/blog/revised/", { kind: "article", contentId: "revised" }),
		page("/blog/fresh/", { kind: "article", contentId: "fresh" }),
	];
	const articles = [
		article("revised", { published: "2026-01-10", updated: "2026-11-20" }),
		article("fresh", { published: "2026-12-01" }),
	];
	const doc = new DOMParser().parseFromString(sitemap(pages, articles), "application/xml");
	const entries = Object.fromEntries(
		[...doc.querySelectorAll("url")].map((url) => [
			url.querySelector("loc")?.textContent,
			url.querySelector("lastmod")?.textContent,
		]),
	);
	expect(entries).toEqual({
		"https://joq.dev/": undefined,
		"https://joq.dev/blog/": undefined,
		"https://joq.dev/blog/revised/": "2026-11-20",
		"https://joq.dev/blog/fresh/": "2026-12-01",
	});
});

test("llms.txt keeps one line per link when a description spans lines", () => {
	const text = llms(
		{ description: "Home" },
		[page("/blog/")],
		[
			{
				...article("multi"),
				data: { ...article("multi").data, description: "First line\nsecond line" },
			},
		],
	);
	expect(text).toContain(
		"- [A title](https://joq.dev/blog/multi/index.md): First line second line\n",
	);
});
