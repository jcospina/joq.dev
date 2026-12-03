import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { JSDOM } from "jsdom";

const sitemap = readFileSync("dist/sitemap.xml", "utf8");
const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => new URL(match[1]));
let javascriptBytes = 0;
for (const url of urls) {
	const html = readFileSync(`dist${url.pathname}index.html`, "utf8");
	const doc = new JSDOM(html).window.document;
	assert.equal(
		doc.querySelectorAll("[data-window]").length,
		1,
		`${url.pathname}: only initial app should be rendered`,
	);
	assert.equal(doc.querySelector('link[rel="canonical"]').href, url.href);
	assert.ok(doc.querySelector("h1")?.textContent);
	assert.ok(doc.querySelector('meta[name="description"]')?.content);
	assert.ok(JSON.parse(doc.querySelector("[data-page-schema]").textContent)["@context"]);
	assert.equal(doc.querySelector('meta[name="robots"]'), null);
	// Link previews fetch only the server HTML: every listed page names a title and an image that exists.
	const og = (property) => doc.querySelector(`meta[property="og:${property}"]`)?.content;
	assert.equal(og("url"), url.href, `${url.pathname}: og:url must match the canonical URL`);
	assert.ok(
		og("title") && og("description") && og("image:alt"),
		`${url.pathname}: incomplete preview`,
	);
	const image = new URL(og("image"));
	assert.ok(
		image.origin === url.origin && existsSync(`dist${image.pathname}`),
		`${url.pathname}: preview image ${image.href} is not in the build`,
	);
	const ids = [...doc.querySelectorAll("[id]")].map((el) => el.id);
	assert.equal(new Set(ids).size, ids.length, `${url.pathname}: duplicate IDs`);
	for (const anchor of doc.querySelectorAll('a[href^="#"]')) {
		assert.ok(
			doc.getElementById(anchor.getAttribute("href").slice(1)),
			`${url.pathname}: missing anchor`,
		);
	}
	const scripts = [...doc.querySelectorAll("script[src]")];
	const bytes = scripts.reduce(
		(sum, script) => sum + gzipSync(readFileSync(`dist${script.getAttribute("src")}`)).length,
		0,
	);
	javascriptBytes = Math.max(javascriptBytes, bytes);
	if (url.pathname === "/") {
		assert.ok(Buffer.byteLength(html) < 33792, "Home HTML exceeds 33 KiB");
	}
}
const notFound = new JSDOM(readFileSync("dist/404.html", "utf8")).window.document;
assert.ok(notFound.querySelector('[data-window] [data-code="404"]'), "Missing static 404 status");
assert.ok(notFound.querySelector("[data-window] h1")?.textContent.trim(), "Missing 404 heading");
// Shell styles (AGENTS.md): each page links each shell's sheet once, with its media and after the
// shared sheets, and no sheet that blocks both shells carries the shell breakpoint.
const shellMedia = {
	desktop: "not screen and (width <= 1024px)",
	mobile: "screen and (width <= 1024px)",
};
const pages = readdirSync("dist", { recursive: true }).filter((file) => file.endsWith(".html"));
let shellPages = 0;
for (const page of pages) {
	const doc = new JSDOM(readFileSync(`dist/${page}`, "utf8")).window.document;
	const links = [...doc.querySelectorAll('link[rel="stylesheet"]')];
	const shared = links.filter((link) => !link.media);
	for (const link of shared) {
		const css = readFileSync(`dist${link.getAttribute("href")}`, "utf8");
		assert.doesNotMatch(
			css,
			/@media[^{]*\b102[45]px\b/,
			`${page}: ${link.getAttribute("href")} blocks both shells but targets the shell breakpoint`,
		);
	}
	if (!doc.querySelector("#experience")) {
		continue;
	}
	shellPages += 1;
	// A page left out of the sitemap must point search engines at one that is in it, or opt out.
	const canonical = doc.querySelector('link[rel="canonical"]')?.href;
	assert.ok(
		urls.some((url) => url.href === canonical) || doc.querySelector('meta[name="robots"]'),
		`${page}: canonical ${canonical} is neither in the sitemap nor noindex`,
	);
	for (const [shell, media] of Object.entries(shellMedia)) {
		const sheets = links.filter((link) => link.media === media);
		assert.equal(sheets.length, 1, `${page}: link the ${shell} shell sheet once, with ${media}`);
		assert.ok(
			shared.every((link) => links.indexOf(link) < links.indexOf(sheets[0])),
			`${page}: the ${shell} shell sheet must follow every shared stylesheet`,
		);
	}
	// The gate after the shell sheets holds the page in every engine until the visitor's sheet loads.
	const gate = doc.querySelector("script[data-shell-gate]");
	assert.ok(
		gate && !gate.src && gate.textContent.trim() && !gate.type,
		`${page}: a non-empty classic inline script must follow the shell sheets`,
	);
	assert.ok(
		links.every(
			(link) =>
				link.compareDocumentPosition(gate) & doc.defaultView.Node.DOCUMENT_POSITION_FOLLOWING,
		),
		`${page}: the shell gate must follow every stylesheet`,
	);
	assert.ok(
		[...doc.body.querySelectorAll("main, section, [data-window]")].every(
			(node) =>
				gate.compareDocumentPosition(node) & doc.defaultView.Node.DOCUMENT_POSITION_FOLLOWING,
		),
		`${page}: the shell gate must come before the page content`,
	);
}
console.log(
	`Verified shell styles on ${shellPages} desktop pages and ${pages.length} built pages.`,
);
const allJavascriptBytes = readdirSync("dist/_astro")
	.filter((file) => file.endsWith(".js"))
	.reduce((sum, file) => sum + gzipSync(readFileSync(`dist/_astro/${file}`)).length, 0);
console.log(
	`Verified ${urls.length} static routes: content, canonical, schema, anchors, unique IDs, and home HTML size. Entry JavaScript: ${javascriptBytes} bytes gzip; all emitted JavaScript (including lazy controllers): ${allJavascriptBytes} bytes gzip.`,
);
