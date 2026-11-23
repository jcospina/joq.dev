import { realpathSync, statSync } from "node:fs";
import { basename, extname, relative, resolve, sep } from "node:path";

export const extensions = [
	"astro",
	"ts",
	"tsx",
	"mts",
	"cts",
	"js",
	"jsx",
	"mjs",
	"cjs",
	"json",
	"jsonc",
	"css",
	"grit",
	"html",
	"md",
	"yaml",
	"yml",
];

function pathsIn(input) {
	if (!input || typeof input !== "object") {
		return [];
	}
	return ["file_path", "path", "file_paths", "paths"]
		.flatMap((key) => [input[key]].flat())
		.filter((path) => typeof path === "string");
}

function pathsInPatch(patch) {
	if (typeof patch !== "string") {
		return [];
	}
	return Array.from(
		patch.matchAll(/^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+)\r?$/gm),
		([, path]) => path.trimEnd(),
	);
}

export function candidates({ tool_input: input }) {
	const patches =
		typeof input === "string" ? [input] : [input?.patch, input?.input, input?.command];
	return [...new Set([...pathsIn(input), ...patches.flatMap(pathsInPatch)])];
}

export function workspaceFiles(paths, root, base = root) {
	const realRoot = realpathSync(root);
	const files = paths.map((path) => eligiblePath(resolve(base, path), realRoot)).filter(Boolean);
	return [...new Set(files)];
}

function eligiblePath(path, root) {
	if (!extensions.includes(extname(path).slice(1)) || basename(path).startsWith(".env")) {
		return;
	}
	if (!statSync(path, { throwIfNoEntry: false })?.isFile()) {
		return;
	}
	const real = realpathSync(path);
	const rel = relative(root, real);
	if (rel === ".." || rel.startsWith(`..${sep}`)) {
		return;
	}
	const excluded = [".git", "node_modules", ".astro", "dist", "coverage"];
	if (rel.split(sep).some((part) => excluded.includes(part))) {
		return;
	}
	return real;
}

export function eligibleFiles(payload, root) {
	const base = payload.tool_input?.cwd ?? payload.tool_input?.workdir ?? payload.cwd ?? root;
	return workspaceFiles(candidates(payload), root, base);
}
