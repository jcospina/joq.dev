import { existsSync, realpathSync, statSync } from "node:fs";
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
	"html",
	"md",
];

export function candidates(payload) {
	const input = payload.tool_input;
	const paths = [];
	if (input && typeof input === "object") {
		for (const key of ["file_path", "path", "file_paths", "paths"]) {
			const value = input[key];
			paths.push(...(Array.isArray(value) ? value : [value]).filter((p) => typeof p === "string"));
		}
	}
	const patches =
		typeof input === "string" ? [input] : [input?.patch, input?.input, input?.command];
	for (const patch of patches) {
		if (typeof patch !== "string") continue;
		for (const match of patch.matchAll(
			/^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+)\r?$/gm,
		))
			paths.push(match[1].trimEnd());
	}
	return [...new Set(paths)];
}

export function eligibleFiles(payload, root) {
	const base = payload.tool_input?.cwd ?? payload.tool_input?.workdir ?? payload.cwd ?? root;
	return [...new Set(candidates(payload).map((p) => resolve(base, p)))].filter((path) => {
		if (!existsSync(path) || !statSync(path).isFile()) return false;
		const rel = relative(realpathSync(root), realpathSync(path));
		return (
			rel &&
			rel !== ".." &&
			!rel.startsWith(`..${sep}`) &&
			!rel
				.split(sep)
				.some((part) => [".git", "node_modules", ".astro", "dist", "coverage"].includes(part)) &&
			!basename(path).startsWith(".env") &&
			extensions.includes(extname(path).slice(1))
		);
	});
}
