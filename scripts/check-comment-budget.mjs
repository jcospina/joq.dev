// Comment budget (AGENTS.md "Comments"): 10 lines atop a file, 2 above anything else and 1 above a
// property of an interface or object type. Blank comment lines count; bare delimiters and tool
// pragmas do not. Pass paths to check a slice: node scripts/check-comment-budget.mjs src/site
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import ts from "typescript";

export const budgets = { header: 10, block: 2, member: 1 };

const governed = /\.(astro|css|grit|[cm]?[jt]sx?)$/;
const delimiter = /^(\{?\/\*+|\*+\/\}?|\{?\/\*+\s*\*+\/\}?|<!--|-->)$/;
const pragma = /^(@ts-|biome-ignore|eslint-|prettier-ignore|<reference\b)/;
const blockOpener = /^\{?\/\*/;

function proseOf(line) {
	return line
		.replace(/^(\/{2,}|\{?\/\*+|<!--|\*+(?!\/))/, "")
		.replace(/(\*+\/\}?|-->)$/, "")
		.trim();
}

function costOf(line) {
	return delimiter.test(line) || pragma.test(proseOf(line)) ? 0 : 1;
}

function opensComment(line, markup) {
	return line.startsWith("//") || blockOpener.test(line) || (markup && line.startsWith("<!--"));
}

/** The closer a multi-line comment still waits for after this line, or null once it is shut. */
function stillOpen(line, waiting, markup) {
	if (waiting) {
		return line.includes(waiting) ? null : waiting;
	}
	if (blockOpener.test(line)) {
		return line.replace(blockOpener, "").includes("*/") ? null : "*/";
	}
	if (markup && line.startsWith("<!--")) {
		return line.slice(4).includes("-->") ? null : "-->";
	}
	return null;
}

function kindOf(line, index, context) {
	if (context.waiting) {
		return "comment";
	}
	if (index === 0 && (line.startsWith("#!") || (context.markup && line === "---"))) {
		return "skip";
	}
	if (line === "") {
		return "blank";
	}
	return opensComment(line, context.markup) ? "comment" : "code";
}

export function scanLines(text, markup = false) {
	const context = { markup, waiting: null };
	return text.split("\n").map((raw, index) => {
		const line = raw.trim();
		const kind = kindOf(line, index, context);
		if (kind !== "comment") {
			return { kind, cost: 0 };
		}
		context.waiting = stillOpen(line, context.waiting, markup);
		return { kind, cost: costOf(line) };
	});
}

function blocksOf(lines) {
	const blocks = [];
	let open = null;
	lines.forEach((line, index) => {
		if (line.kind !== "comment") {
			open = null;
			return;
		}
		if (!open) {
			open = { start: index, end: index, cost: 0 };
			blocks.push(open);
		}
		open.end = index;
		open.cost += line.cost;
	});
	return blocks;
}

/** Where each script in a file starts, so type members map back to file lines. */
function scriptsOf(path, text) {
	if (/\.(css|grit)$/.test(path)) {
		return [];
	}
	if (!path.endsWith(".astro")) {
		return [{ code: text, offset: 0 }];
	}
	const scripts = [];
	const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
	if (frontmatter) {
		scripts.push({ code: frontmatter[1], offset: 1 });
	}
	for (const match of text.matchAll(/(<script\b[^>]*>)([\s\S]*?)<\/script>/g)) {
		const offset = text.slice(0, match.index + match[1].length).split("\n").length - 1;
		scripts.push({ code: match[2], offset });
	}
	return scripts;
}

/** Lines that open with a type member; `light: { x: number }` in a signature is not one. */
function memberLines(path, text) {
	const lines = new Set();
	for (const { code, offset } of scriptsOf(path, text)) {
		const file = ts.createSourceFile("budget.ts", code, ts.ScriptTarget.Latest, true);
		const visit = (node) => {
			const start = ts.isTypeElement(node) ? node.getStart(file) : -1;
			const { line } = file.getLineAndCharacterOfPosition(Math.max(start, 0));
			if (
				start >= 0 &&
				code.slice(file.getPositionOfLineAndCharacter(line, 0), start).trim() === ""
			) {
				lines.add(offset + line);
			}
			ts.forEachChild(node, visit);
		};
		visit(file);
	}
	return lines;
}

/** Comments before the first code line read as one header, blank lines between them included. */
function headerOf(lines, blocks) {
	const firstCode = lines.findIndex((line) => line.kind === "code");
	const count = blocks.filter((block) => firstCode === -1 || block.end < firstCode).length;
	if (count === 0) {
		return { count, found: [] };
	}
	const start = blocks[0].start;
	const cost = lines
		.slice(start, blocks[count - 1].end + 1)
		.reduce((sum, line) => sum + (line.kind === "blank" ? 1 : line.cost), 0);
	return { count, found: [{ line: start + 1, cost, budget: budgets.header, kind: "file header" }] };
}

function budgetOf(block, lines, members) {
	let next = block.end + 1;
	while (next < lines.length && lines[next].kind !== "code") {
		next += 1;
	}
	if (members.has(next)) {
		return { budget: budgets.member, kind: "type member comment" };
	}
	return { budget: budgets.block, kind: "comment" };
}

export function overBudget(path, text) {
	const lines = scanLines(text, path.endsWith(".astro"));
	const blocks = blocksOf(lines);
	const header = headerOf(lines, blocks);
	const members = memberLines(path, text);
	const rest = blocks
		.slice(header.count)
		.map((block) => ({
			line: block.start + 1,
			cost: block.cost,
			...budgetOf(block, lines, members),
		}));
	return [...header.found, ...rest]
		.filter((comment) => comment.cost > comment.budget)
		.map((comment) => ({ path, ...comment }));
}

function governedFiles(scopes) {
	return execFileSync(
		"git",
		["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", ...scopes],
		{ encoding: "utf8" },
	)
		.split("\0")
		.filter((path) => governed.test(path) && existsSync(path));
}

if (import.meta.main) {
	const found = governedFiles(process.argv.slice(2)).flatMap((path) =>
		overBudget(path, readFileSync(path, "utf8")),
	);
	for (const comment of found) {
		console.error(
			`${comment.path}:${comment.line} ${comment.kind} runs ${comment.cost} lines, budget ${comment.budget}.`,
		);
	}
	if (found.length > 0) {
		console.error(
			`\n${found.length} comments over budget. Keep only what the code cannot say on its own.`,
		);
		process.exitCode = 1;
	}
}
