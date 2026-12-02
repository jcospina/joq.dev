import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";

const scripts = resolve(import.meta.dirname, "..");
const now = new Date();
const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
	.map((part) => String(part).padStart(2, "0"))
	.join("-");

function workspace(t, files) {
	const cwd = mkdtempSync(join(tmpdir(), "joq-articles-"));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	execFileSync("git", ["init", "--quiet"], { cwd });
	mkdirSync(join(cwd, "src/content/articles"), { recursive: true });
	for (const [path, frontmatter] of Object.entries(files)) {
		mkdirSync(dirname(join(cwd, path)), { recursive: true });
		writeFileSync(join(cwd, path), `---\ntitle: A title\n${frontmatter}---\n\nBody.\n`);
	}
	const run = (script, ...args) =>
		spawnSync(process.execPath, [join(scripts, script), ...args], { cwd, encoding: "utf8" });
	return { cwd, run, read: (path) => readFileSync(join(cwd, path), "utf8") };
}

test("the pre-commit refuses drafts and stamps the commit day on published articles", (t) => {
	const files = {
		"src/content/articles/draft.md": "draft: true\n",
		"src/content/articles/implicit-draft.md": "tags: []\n",
		"src/content/articles/ready.md": "description: Ready\ndraft: false\n",
		"src/content/articles/blank-date.md": "published:\ndraft: false\n",
		"src/content/articles/dated.md": "published: 2026-01-01\ndraft: false\n",
		"tests/fixtures/draft.md": "draft: true\n",
	};
	const { cwd, run, read } = workspace(t, files);
	const staged = Object.keys(files).map((path) => join(cwd, path));
	const result = run("check-articles.mjs", "--stamp", ...staged);
	assert.equal(result.status, 1, result.stderr);
	assert.match(
		result.stderr,
		/draft\.md is a draft.*git restore --staged src\/content\/articles\/draft\.md/,
	);
	assert.match(result.stderr, /implicit-draft\.md is a draft/);
	assert.doesNotMatch(result.stderr, /dated\.md|ready\.md|tests\/fixtures/);
	assert.match(
		read("src/content/articles/ready.md"),
		new RegExp(`Ready\npublished: ${today}\ndraft: false\n`),
	);
	assert.match(
		read("src/content/articles/blank-date.md"),
		new RegExp(`^published: ${today}$`, "m"),
	);
	assert.match(read("src/content/articles/dated.md"), /^published: 2026-01-01$/m);
	assert.match(read("src/content/articles/draft.md"), /^draft: true$/m);
});

test("lint requires tracked articles to be published and dated, ignoring local drafts", (t) => {
	const { cwd, run, read } = workspace(t, {
		"src/content/articles/draft.md": "draft: true\n",
		"src/content/articles/undated.md": "draft: false\n",
		"src/content/articles/dated.md": "published: 2026-01-01\ndraft: false\n",
		"src/content/articles/local-draft.md": "draft: true\n",
	});
	const git = (...args) => execFileSync("git", args, { cwd });
	git("add", "src/content/articles/draft.md", "src/content/articles/undated.md");
	git("add", "src/content/articles/dated.md");
	const invalid = run("check-articles.mjs");
	assert.equal(invalid.status, 1, invalid.stderr);
	assert.match(invalid.stderr, /draft\.md is tracked as a draft.*git rm --cached/);
	assert.match(invalid.stderr, /undated\.md is published without a date/);
	assert.doesNotMatch(invalid.stderr, /local-draft|\/dated\.md/);
	assert.doesNotMatch(read("src/content/articles/undated.md"), /published/);

	git("rm", "--cached", "--quiet", "src/content/articles/draft.md");
	writeFileSync(
		join(cwd, "src/content/articles/undated.md"),
		"---\ntitle: A title\npublished: 2026-01-02\ndraft: false\n---\n",
	);
	const valid = run("check-articles.mjs");
	assert.equal(valid.status, 0, valid.stderr);
});

test("new:article starts a draft whose filename the collection accepts", (t) => {
	const { run, read } = workspace(t, {});
	const created = run("new-article.mjs", "Café: A", "Título");
	assert.equal(created.status, 0, created.stderr);
	const article = read("src/content/articles/cafe-a-titulo.md");
	assert.match(article, /^---\ntitle: "Café: A Título"\ndescription: TODO\ndraft: true\n/);
	assert.doesNotMatch(article, /^published:/m);

	const stamp = run("check-articles.mjs", "--stamp", "src/content/articles/cafe-a-titulo.md");
	assert.equal(stamp.status, 1, "a fresh article is a draft and cannot be committed");
	assert.equal(run("new-article.mjs", "Café: A Título").status, 1, "existing drafts are kept");
	assert.match(run("new-article.mjs").stderr, /Usage: npm run new:article "Article title"/);
});
