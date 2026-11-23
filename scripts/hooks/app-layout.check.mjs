import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, test } from "node:test";

const repo = resolve(import.meta.dirname, "../..");
const root = mkdtempSync(join(tmpdir(), "joq-app-layout-"));
after(() => rmSync(root, { recursive: true, force: true }));
cpSync(join(repo, ".gitignore"), join(root, ".gitignore"));
cpSync(join(repo, "biome.json"), join(root, "biome.json"));
cpSync(join(repo, "scripts/biome"), join(root, "scripts/biome"), { recursive: true });
function lint(file, source) {
	const path = join(root, file);
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, source);
	const run = spawnSync(join(repo, "node_modules/.bin/biome"), ["lint", file], {
		cwd: root,
		encoding: "utf8",
	});
	return { status: run.status, output: run.stdout + run.stderr };
}

const view = "src/apps/future/View.css";
test("Biome requires TypeScript for source modules anywhere under src", () => {
	for (const file of [
		"src/root.js",
		"src/apps/future/View.jsx",
		"src/site/build.mjs",
		"src/lib/deep/config.cjs",
	]) {
		const run = lint(file, "export const value = 1;");
		assert.equal(run.status, 1, run.output);
		assert.ok(run.output.includes("Use TypeScript for source modules"), run.output);
	}
	for (const file of [
		"src/root.ts",
		"src/component.tsx",
		"src/module.mts",
		"src/module.cts",
		"scripts/build.mjs",
	]) {
		const run = lint(file, "export const value = 1;");
		assert.equal(run.status, 0, run.output);
	}
});

for (const [name, file, source, diagnostic] of [
	[
		"viewport query",
		view,
		"@media screen and (640px < width) { .a { display: grid; } }",
		"Viewport size belongs",
	],
	[
		"private breakpoint",
		view,
		"@container app (width < 600px) { .a { display: flex; } }",
		"1024px breakpoint",
	],
	[
		"unnamed container",
		view,
		"@container (width <= 1024px) { .a { display: flex; } }",
		"1024px breakpoint",
	],
	[
		"wrong boundary",
		view,
		"@container app (width >= 1024px) { .a { display: grid; } }",
		"1024px breakpoint",
	],
	["viewport unit", view, ".a { padding: 5vw; }", "pane's inline size"],
	["shell selector", view, ".mobile-ready .a { display: block; }", "either shell"],
	["imported styles", view, "@import './phone.css';", "Keep app styles together"],
	[
		"second stylesheet",
		"src/apps/future/Phone.css",
		".a { display: grid; }",
		"Each app owns one stylesheet",
	],
	[
		"inline Astro stylesheet",
		"src/apps/future/View.astro",
		"<style>.a { display: grid; }</style>",
		"style element is restricted",
	],
	[
		"client viewport query",
		"src/apps/future/client.ts",
		"window.matchMedia('(max-width: 1024px)');",
		"observeAppLayout",
	],
	[
		"client private breakpoint",
		"src/apps/future/client.ts",
		"export const small = window.innerWidth <= 768;",
		"observeAppLayout",
	],
	[
		"external app stylesheet",
		"src/apps/future/View.astro",
		"---\nimport './styles.scss';\n---\n<p>Hello</p>",
		"Import the app's ./View.css",
	],
]) {
	test(`Biome rejects ${name} in a new app`, () => {
		const run = lint(file, source);
		assert.equal(run.status, 1, run.output);
		assert.ok(run.output.includes(diagnostic), run.output);
	});
}

test("Biome accepts both app sizes, accessibility preferences and shell viewport queries", () => {
	for (const [file, source] of [
		[view, "@container app (width <= 1024px) { .a { width: 90cqi; } }"],
		[view, "@container app (width > 1024px) { .a { display: grid; } }"],
		[view, "@media (prefers-reduced-motion: reduce) { .a { animation: none; } }"],
		["src/apps/future/View.astro", "---\nimport './View.css';\n---\n<p>Hello</p>"],
		["src/apps/future/client.ts", "window.matchMedia('(prefers-reduced-motion: reduce)');"],
		["src/layouts/Shell.css", "@media (max-width: 1024px) { .shell { display: grid; } }"],
	]) {
		const run = lint(file, source);
		assert.equal(run.status, 0, run.output);
	}
});
