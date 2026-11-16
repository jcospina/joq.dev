import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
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
	assert.ok(JSON.parse(doc.querySelector("[data-page-schema]").textContent).author.name);
	assert.equal(doc.querySelector('meta[name="robots"]'), null);
	const ids = [...doc.querySelectorAll("[id]")].map((el) => el.id);
	assert.equal(new Set(ids).size, ids.length, `${url.pathname}: duplicate IDs`);
	for (const anchor of doc.querySelectorAll('a[href^="#"]'))
		assert.ok(
			doc.getElementById(anchor.getAttribute("href").slice(1)),
			`${url.pathname}: missing anchor`,
		);
	const scripts = [...doc.querySelectorAll("script[src]")];
	const bytes = scripts.reduce(
		(sum, script) => sum + gzipSync(readFileSync(`dist${script.getAttribute("src")}`)).length,
		0,
	);
	assert.ok(bytes < 12288, `${url.pathname}: desktop JavaScript exceeds 12 KiB gzip (${bytes})`);
	javascriptBytes = Math.max(javascriptBytes, bytes);
	if (url.pathname === "/") assert.ok(Buffer.byteLength(html) < 24576, "Home HTML exceeds 24 KiB");
}
assert.ok(readFileSync("dist/404.html", "utf8").includes("Page not found"));
const allJavascriptBytes = readdirSync("dist/_astro")
	.filter((file) => file.endsWith(".js"))
	.reduce((sum, file) => sum + gzipSync(readFileSync(`dist/_astro/${file}`)).length, 0);
console.log(
	`Verified ${urls.length} static routes: content, canonical, schema, anchors, unique IDs, and bundle budgets. Entry JavaScript: ${javascriptBytes} bytes gzip; all emitted JavaScript (including lazy controllers): ${allJavascriptBytes} bytes gzip.`,
);
