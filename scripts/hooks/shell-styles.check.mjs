import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";

const script = resolve(import.meta.dirname, "../check-shell-styles.mjs");

function project(t, files) {
	const cwd = mkdtempSync(join(tmpdir(), "joq-shell-styles-"));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	execFileSync("git", ["init", "--quiet"], { cwd });
	const write = (path, source) => {
		const file = join(cwd, path);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, source);
	};
	for (const [path, source] of Object.entries(files)) {
		write(path, source);
	}
	return { write, lint: () => spawnSync(process.execPath, [script], { cwd, encoding: "utf8" }) };
}

const valid = {
	"src/styles/shells/desktop.css": '@import "../../components/Dock.desktop.css";\n',
	"src/styles/shells/mobile.css": '@import "../../components/Menu.mobile.css";\n',
	"src/components/Dock.desktop.css": ".dock { display: flex; }\n",
	"src/components/Menu.mobile.css": ".menu { display: grid; }\n",
	"src/components/Window.css": "@container app (width <= 1024px) { .pane { --layout: mobile; } }\n",
	"src/layouts/DesktopLayout.astro":
		'---\nimport desktop from "../styles/shells/desktop.css?url";\nimport mobile from "../styles/shells/mobile.css?url";\n---\n',
};

test("shell styles reach the page only through their shell sheet", (t) => {
	const { lint } = project(t, valid);
	const result = lint();
	assert.equal(result.status, 0, result.stderr);
});

test("only shell files may target the shell breakpoint", (t) => {
	const { write, lint } = project(t, valid);
	write(
		"src/components/Window.css",
		"/* @media (width <= 1024px) in a comment is fine */\n@media screen and (width > 1024px) { .window { position: absolute; } }\n",
	);
	const result = lint();
	assert.equal(result.status, 1);
	assert.match(result.stderr, /src\/components\/Window\.css targets the shell breakpoint/);
});

test("a component may not import a shell file directly", (t) => {
	const { write, lint } = project(t, valid);
	write("src/components/Dock.astro", '---\nimport "./Dock.desktop.css";\n---\n');
	const result = lint();
	assert.equal(result.status, 1);
	assert.match(result.stderr, /Dock\.astro imports src\/components\/Dock\.desktop\.css/);
});

test("every shell file is registered in its own shell sheet", (t) => {
	const { write, lint } = project(t, valid);
	write("src/components/Bar.mobile.css", ".bar { position: sticky; }\n");
	write(
		"src/styles/shells/desktop.css",
		'@import "../../components/Dock.desktop.css";\n@import "../../components/Menu.mobile.css";\n',
	);
	const result = lint();
	assert.equal(result.status, 1);
	assert.match(
		result.stderr,
		/Register src\/components\/Bar\.mobile\.css in src\/styles\/shells\/mobile\.css/,
	);
	assert.match(result.stderr, /desktop\.css imports src\/components\/Menu\.mobile\.css/);
});

test("only the layout links shell sheets, as URLs", (t) => {
	const { write, lint } = project(t, valid);
	write("src/site/boot.ts", 'import "../styles/shells/mobile.css";\n');
	const result = lint();
	assert.equal(result.status, 1);
	assert.match(result.stderr, /boot\.ts imports src\/styles\/shells\/mobile\.css/);
});
