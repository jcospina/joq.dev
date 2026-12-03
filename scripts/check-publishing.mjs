import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { JSDOM } from "jsdom";

const destinations = [
	"src/content/articles/publishing-test-article.md",
	"src/content/articles/publishing-test-draft.md",
	"src/apps/publishing-test-app",
];
for (const path of destinations) {
	assert.ok(!existsSync(path), `Reserved fixture path already exists: ${path}`);
}
function run(command, args, env = process.env) {
	const result = spawnSync(command, args, { stdio: "inherit", env });
	if (result.status !== 0) {
		throw new Error(`${command} ${args.join(" ")} failed (${result.status})`);
	}
}
// Typecheck already runs astro check, so these builds only need the output.
function build() {
	run("npx", ["astro", "build"], { ...process.env, ASTRO_TELEMETRY_DISABLED: "1" });
}
try {
	cpSync("tests/fixtures/publishing/published.md", destinations[0], {
		errorOnExist: true,
		force: false,
	});
	cpSync("tests/fixtures/publishing/draft.md", destinations[1], {
		errorOnExist: true,
		force: false,
	});
	mkdirSync(destinations[2]);
	for (const file of readdirSync("tests/fixtures/publishing/app")) {
		cpSync(
			`tests/fixtures/publishing/app/${file}`,
			`${destinations[2]}/${file.replace(/\.fixture$/, "")}`,
		);
	}

	build();
	const index = new JSDOM(readFileSync("dist/experiments/index.html", "utf8")).window.document;
	assert.ok(index.querySelector('[data-window] a[href="/publishing-test-experiment/"]'));
	assert.ok(!index.querySelector('[data-window] a[href="/publishing-test-app/"]'));
	assert.ok(existsSync("dist/publishing-test-experiment/index.html"));
	const html = readFileSync("dist/blog/publishing-test-article/index.html", "utf8");
	const document = new JSDOM(html).window.document;
	assert.equal(document.querySelectorAll(".footnotes li").length, 2);
	assert.equal(document.querySelectorAll(".article-body blockquote").length, 1);
	for (const anchor of document.querySelectorAll(".article-outline a")) {
		assert.ok(
			document.querySelector(anchor.getAttribute("href")),
			"Outline must use actual rendered heading IDs",
		);
	}
	assert.equal(
		JSON.parse(document.querySelector("[data-page-schema]").textContent)["@type"],
		"Article",
	);
	assert.ok(readFileSync("dist/sitemap.xml", "utf8").includes("/blog/publishing-test-article/"));
	assert.ok(!existsSync("dist/blog/publishing-test-draft"));
	for (const file of readdirSync("dist", { recursive: true }).filter((name) =>
		/\.(html|js|xml)$/.test(name),
	)) {
		const content = readFileSync(`dist/${file}`, "utf8");
		assert.ok(!content.includes("DRAFT_"), `Draft leaked into ${file}`);
		if (file !== "blog/publishing-test-article/index.html") {
			assert.ok(!content.includes("PUBLISHED_BODY_SENTINEL"), `Article body leaked into ${file}`);
		}
	}
	run("node", ["scripts/check-desktop.mjs"]);
	run(
		"npx",
		[
			"playwright",
			"test",
			"--config",
			"playwright.site.config.ts",
			"publishing.spec.ts",
			"dropdown.spec.ts",
		],
		{ ...process.env, PUBLISHING_FIXTURES: "1" },
	);
} finally {
	for (const path of destinations) {
		rmSync(path, { recursive: true, force: true });
	}
	// Restore a clean production artifact: verification fixtures must never ship.
	build();
}
console.log(
	"Verified file-only publishing, draft exclusion, discovered apps, lazy behavior and no-JavaScript reading. Fixtures removed.",
);
