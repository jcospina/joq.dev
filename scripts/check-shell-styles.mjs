// Shell styles (AGENTS.md "Shell styles"): CSS that only one shell uses lives in *.desktop.css or
// *.mobile.css, reaches the page only through that shell's sheet (src/styles/shells/<shell>.css),
// and DesktopLayout links each sheet with its shell's media. The other shell's styles then never
// block the first paint. Nothing else may target the shell breakpoint.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const shells = ["desktop", "mobile"];
const sheetOf = (shell) => `src/styles/shells/${shell}.css`;
const loader = "src/layouts/DesktopLayout.astro";
const sheets = new Set(shells.map(sheetOf));

const files = execFileSync(
	"git",
	["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", "src"],
	{ encoding: "utf8" },
)
	.split("\0")
	.filter((path) => path && existsSync(path));

const fail = (message) => {
	console.error(message);
	process.exitCode = 1;
};
const shellOf = (path) => path.match(/\.(desktop|mobile)\.css$/)?.[1];
const withoutComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, "");

const importsByFile = new Map();
for (const path of files) {
	if (!/\.(css|astro|ts|tsx|js|mjs)$/.test(path)) {
		continue;
	}
	const source = readFileSync(path, "utf8");
	const code = path.endsWith(".css") ? withoutComments(source) : source;
	if (path.endsWith(".css") && /@media[^{]*\b102[45]px\b/.test(code)) {
		fail(
			`${path} targets the shell breakpoint. Move those rules to a .desktop.css or .mobile.css file: its shell sheet is linked with the breakpoint already.`,
		);
	}
	const specifiers = path.endsWith(".css")
		? [...code.matchAll(/@import\s+(?:url\()?["']([^"']+)["']/g)].map((match) => match[1])
		: [...code.matchAll(/(?:import|from)\s*["']([^"']+\.css(?:\?[^"']*)?)["']/g)].map(
				(match) => match[1],
			);
	importsByFile.set(
		path,
		specifiers
			.filter((specifier) => specifier.startsWith("."))
			.map((specifier) => {
				const [file, query = ""] = specifier.split("?");
				return { target: normalize(join(dirname(path), file)), query };
			}),
	);
}

const registered = new Map(shells.map((shell) => [shell, new Set()]));
function checkImport(importer, target, query) {
	const shell = shellOf(target);
	if (shell && importer === sheetOf(shell)) {
		registered.get(shell).add(target);
	} else if (shell) {
		fail(`${importer} imports ${target}. Import it only from ${sheetOf(shell)}.`);
	}
	if (sheets.has(target) && !(importer === loader && query === "url")) {
		fail(`${importer} imports ${target}. Only ${loader} links shell sheets, with ?url.`);
	}
	if (sheets.has(importer) && shell !== importer.match(/(\w+)\.css$/)[1]) {
		fail(`${importer} imports ${target}. A shell sheet imports only its own shell's files.`);
	}
}
for (const [importer, imports] of importsByFile) {
	for (const { target, query } of imports) {
		checkImport(importer, target, query);
	}
}
for (const path of files) {
	const shell = shellOf(path);
	if (shell && !registered.get(shell).has(path)) {
		fail(`Register ${path} in ${sheetOf(shell)}, or it never reaches the page.`);
	}
}
