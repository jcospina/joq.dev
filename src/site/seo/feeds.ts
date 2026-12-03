import type { Resource } from "../../apps/types";
import { author, canonicalPath, origin, siteName } from "./meta";

interface Article {
	id: string;
	data: {
		title: string;
		description: string;
		published: Date;
		updated?: Date | undefined;
		tags: string[];
	};
}
type Page = Pick<Resource, "path" | "title" | "description" | "kind" | "contentId">;

const entities: Record<string, string> = {
	"<": "lt",
	">": "gt",
	"&": "amp",
	"'": "apos",
	'"': "quot",
};
function escapeXml(text: string) {
	return text.replace(/[<>&'"]/g, (char) => `&${entities[char]};`);
}

const day = (date: Date) => date.toISOString().slice(0, 10);
const articleUrl = (article: Article) => `${origin}/blog/${article.id}/`;
export const markdownPath = (article: Article) => `/blog/${article.id}/index.md`;

/** Pages that name another URL as canonical, and status pages, stay out of search. */
function indexable(pages: Page[]) {
	return pages.filter((page) => page.kind !== "status" && canonicalPath(page.path) === page.path);
}

export function sitemap(pages: Page[], articles: Article[]) {
	const dates = new Map(
		articles.map((article) => [article.id, article.data.updated ?? article.data.published]),
	);
	const urls = [{ path: "/" } as Page, ...indexable(pages)].map((page) => {
		const modified = page.contentId ? dates.get(page.contentId) : undefined;
		const lastmod = modified ? `<lastmod>${day(modified)}</lastmod>` : "";
		return `<url><loc>${escapeXml(origin + page.path)}</loc>${lastmod}</url>`;
	});
	return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`;
}

export function rss(blog: Pick<Resource, "description">, articles: Article[]) {
	const items = articles.map((article) => {
		const { title, description, published, tags } = article.data;
		const url = escapeXml(articleUrl(article));
		const categories = tags.map((tag) => `<category>${escapeXml(tag)}</category>`).join("");
		return `<item><title>${escapeXml(title)}</title><link>${url}</link><guid isPermaLink="true">${url}</guid><pubDate>${published.toUTCString()}</pubDate><description>${escapeXml(description)}</description>${categories}</item>`;
	});
	return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${siteName}</title><link>${origin}/blog/</link><description>${escapeXml(blog.description)}</description><language>en</language><atom:link href="${origin}/rss.xml" rel="self" type="application/rss+xml"/>${items.join("")}</channel></rss>`;
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

export function llms(home: Pick<Resource, "description">, pages: Page[], articles: Article[]) {
	const writing = articles.map(
		(article) =>
			`- [${oneLine(article.data.title)}](${origin}${markdownPath(article)}): ${oneLine(article.data.description)}`,
	);
	const site = indexable(pages)
		.filter((page) => page.kind !== "article")
		.map(
			(page) => `- [${oneLine(page.title)}](${origin}${page.path}): ${oneLine(page.description)}`,
		);
	return [
		`# ${siteName}`,
		"",
		`> Personal site of ${author.name}, a senior fullstack engineer from Colombia: writing, field notes and small experiments.`,
		"",
		"Articles link to Markdown copies of each page. The HTML pages work without JavaScript.",
		"",
		"## Articles",
		"",
		...writing,
		"",
		"## Pages",
		"",
		`- [About me](${origin}/): ${oneLine(home.description)}`,
		...site,
		"",
		"## Optional",
		"",
		`- [RSS feed](${origin}/rss.xml): Every article with its summary.`,
		"",
	].join("\n");
}

export function markdown(article: Article & { body?: string | undefined }) {
	const { title, description, published } = article.data;
	return `# ${title}\n\n> ${oneLine(description)}\n\nBy ${author.name}, published ${day(published)}. Canonical page: ${articleUrl(article)}\n\n${article.body?.trim() ?? ""}\n`;
}
