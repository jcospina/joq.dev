import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { overBudget } from "../check-comment-budget.mjs";

const script = resolve(import.meta.dirname, "../check-comment-budget.mjs");
const lines = (count, prefix = "// line") =>
	Array.from({ length: count }, (_, i) => `${prefix} ${i}`).join("\n");
const budgetsOf = (path, source) => overBudget(path, source).map(({ kind, cost }) => [kind, cost]);

test("a file header gets ten lines, blank comment lines and gaps included", () => {
	assert.deepEqual(budgetsOf("a.ts", `${lines(10)}\nconst a = 1;\n`), []);
	assert.deepEqual(budgetsOf("a.ts", `${lines(5)}\n//\n${lines(5)}\nconst a = 1;\n`), [
		["file header", 11],
	]);
	assert.deepEqual(budgetsOf("a.ts", `${lines(5)}\n\n${lines(5)}\nconst a = 1;\n`), [
		["file header", 11],
	]);
});

test("bare delimiters and tool pragmas are free", () => {
	const jsdoc = "/**\n * one\n * two\n */\nfunction f() {}\n";
	assert.deepEqual(budgetsOf("a.ts", `const a = 1;\n${jsdoc}`), []);
	const pragmas = "// biome-ignore lint: reason\n// @ts-expect-error\n// one\n// two\nf();\n";
	assert.deepEqual(budgetsOf("a.ts", `const a = 1;\n${pragmas}`), []);
	assert.deepEqual(budgetsOf("a.d.ts", '/// <reference types="astro/client" />\n'), []);
});

test("anything below the header gets two lines", () => {
	const source = "import x from 'x';\n/**\n * one\n *\n * two\n */\nexport class Lens {}\n";
	assert.deepEqual(budgetsOf("a.ts", source), [["comment", 3]]);
	assert.deepEqual(budgetsOf("a.css", `.a {}\n/* one\n   two\n   three */\n.b {}\n`), [
		["comment", 3],
	]);
});

test("a type member gets one line, but a signature's inline type is not a member", () => {
	const source = [
		"interface Props {",
		"\t/** one */",
		"\ta: string;",
		"\t// one",
		"\t// two",
		"\tb?: number;",
		"}",
		"// one",
		"// two",
		"function f(light: { x: number }) {}",
	].join("\n");
	assert.deepEqual(budgetsOf("a.ts", `const a = 1;\n${source}`), [["type member comment", 2]]);
});

test("Astro frontmatter, scripts and markup comments are budgeted in place", () => {
	const source = [
		"---",
		lines(10),
		"interface Props {",
		"\t// one",
		"\t// two",
		"\ttitle: string;",
		"}",
		"---",
		"<!--",
		"\tone",
		"\ttwo",
		"\tthree",
		"-->",
		"<div />",
	].join("\n");
	assert.deepEqual(budgetsOf("Page.astro", source), [
		["type member comment", 2],
		["comment", 3],
	]);
});

test("the command reports every block over budget and checks only the paths it is given", (t) => {
	const cwd = mkdtempSync(join(tmpdir(), "joq-comment-budget-"));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	execFileSync("git", ["init", "--quiet"], { cwd });
	const write = (path, source) => {
		mkdirSync(dirname(join(cwd, path)), { recursive: true });
		writeFileSync(join(cwd, path), source);
	};
	write("src/clean.ts", "// Short and to the point.\nexport const a = 1;\n");
	write("src/wordy.ts", `export const a = 1;\n${lines(3)}\nexport const b = 2;\n`);
	write("other/wordy.css", `/*\n${lines(11, " * line")}\n */\n.a {}\n`);
	const lint = (...paths) =>
		spawnSync(process.execPath, [script, ...paths], { cwd, encoding: "utf8" });

	const all = lint();
	assert.equal(all.status, 1);
	assert.match(all.stderr, /src\/wordy\.ts:2 comment runs 3 lines, budget 2\./);
	assert.match(all.stderr, /2 comments over budget/);
	assert.equal(lint("src/clean.ts").status, 0);
	assert.equal(lint("src").status, 1);
});
