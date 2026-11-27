import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, test } from "node:test";

const repo = resolve(import.meta.dirname, "../..");
const root = mkdtempSync(join(tmpdir(), "joq-spacing-tokens-"));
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

const sheet = "src/components/future/Future.css";
for (const [name, declaration, diagnostic] of [
	["raw px padding", "padding: 6px;", "--space-* tokens"],
	["second raw value in a shorthand", "padding: var(--space-2) 10px;", "--space-* tokens"],
	["rem margin", "margin: 1rem 0;", "--space-* tokens"],
	["em gap", "gap: 0.5em;", "--space-* tokens"],
	["logical scroll margin", "scroll-margin-block: 1rem;", "--space-* tokens"],
	["inset offset", "inset: auto 16px 16px auto;", "--space-* tokens"],
	["physical offset", "bottom: 3px;", "--space-* tokens"],
	["raw endpoint beside a fluid value", "scroll-margin-top: min(5rem, 10dvh);", "--space-* tokens"],
	["raw var() fallback", "padding: var(--inset, 12px);", "--space-* tokens"],
	["spacing custom property", "--header-padding: 18px;", "--space-* tokens"],
	["axis spacing custom property", "--tab-padding-y: 3px;", "--space-* tokens"],
	["unbounded viewport unit", "gap: 2vw;", "Fluid spacing stays between tokens"],
	["fractional token factor", "padding: calc(var(--space-1) * 2.5);", "whole numbers"],
	["fractional unit factor", "gap: calc(0.35 * var(--choice-unit));", "whole numbers"],
]) {
	test(`Biome rejects ${name}`, () => {
		const run = lint(sheet, `.a { ${declaration} }`);
		assert.equal(run.status, 1, run.output);
		assert.ok(run.output.includes(diagnostic), run.output);
	});
}

test("Biome accepts tokens, whole multiples, fluid ranges and non-spacing lengths", () => {
	const run = lint(
		sheet,
		`.a {
	padding: var(--space-2) var(--space-3);
	margin: 0 auto calc(var(--space-1) * 7);
	margin-inline-start: calc(var(--space-1) * -1);
	gap: 0 var(--space-1);
	inset: 0 0 auto auto;
	top: 50%;
	left: max(2%, calc(100% - var(--frame-width) - var(--space-1) * 7));
	column-gap: clamp(var(--space-3), 4vw, var(--space-6));
	scroll-margin-top: min(calc(var(--space-4) * 5), 10dvh);
	margin-block-end: calc(var(--pocket-height, 0px) + var(--space-2));
	margin-top: calc((var(--track) - var(--thumb)) / 2);
	--pane-inset: clamp(var(--space-4), min(var(--space-2) + 5cqi, var(--space-4) + 2.5cqi), var(--space-9));
	--pane-clearance: 0px;
	--inset-radius: 12px;
	--inset-rest: 0.65px;
	border-top: 1px solid currentColor;
	outline-offset: 3px;
	width: 12px;
	font-size: 0.8rem;
}`,
	);
	assert.equal(run.status, 0, run.output);
});

test("Biome lets the spacing scale define its own raw values", () => {
	const run = lint(
		"src/styles/frosted-glass/spacing.css",
		":root { --space-1: 4px; --space-2: 8px; --space-gutter: 24px; }",
	);
	assert.equal(run.status, 0, run.output);
});
