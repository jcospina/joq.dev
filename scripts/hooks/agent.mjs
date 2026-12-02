import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { candidates, eligibleFiles } from "./files.mjs";
import { snapshot, snapshotPath, stopChanges } from "./turn.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const config = JSON.parse(readFileSync(new URL("./policy.json", import.meta.url), "utf8"));
function run(command, args, timeout = 60000) {
	const result = spawnSync(command, args, {
		cwd: root,
		encoding: "utf8",
		timeout,
		maxBuffer: 4 * 1024 * 1024,
		env: { ...process.env, NO_COLOR: "1" },
	});
	if (result.error || result.status !== 0) {
		throw new Error(
			`${command} failed: ${result.error?.message ?? ""}\n${result.stdout ?? ""}\n${result.stderr ?? ""}`.slice(
				-12000,
			),
		);
	}
	return result.stdout;
}
function guardShell(command) {
	if (/(?:--no-verify|\bHUSKY\s*=\s*['"]?0\b|core\.hooksPath\s*=)/.test(command)) {
		throw new Error("Do not bypass Git hooks. Fix the failing check and retry.");
	}
	if (/(?:^|[\s;&|()])(?:bunx|bun|pnpm|yarn)(?:\s|$)/.test(command)) {
		throw new Error("Use this project's npm scripts and package-lock.json.");
	}
	if (
		config.dangerousCommands.blockedPatterns.some((pattern) =>
			new RegExp(pattern, "i").test(command),
		)
	) {
		throw new Error(
			"Destructive command matched repository policy. Review the intended operation with the user.",
		);
	}
	const branch = command.match(
		/\bgit\s+(?:checkout\s+-b|switch\s+(?:-c|--create))\s+['"]?([^\s'";]+)/,
	)?.[1];
	if (branch && !new RegExp(config.branchNaming.pattern).test(branch)) {
		throw new Error(
			"Use codex/<description> or a conventional branch prefix such as feat/ or fix/.",
		);
	}
	checkCommit(command);
	if (/\bgh\s+pr\s+create\b/.test(command)) {
		run("npm", ["run", "validate"], 300000);
	}
}

function checkCommit(command) {
	if (config.conventionalCommits.enabled && /\bgit\s+commit\b/.test(command)) {
		const message = command.match(
			/\bgit\s+commit\b[^\n]*?\s(?:-m|--message)(?:\s+|=)(?:"([^"\n]*)"|'([^'\n]*)')/,
		);
		const subject = message?.[1] ?? message?.[2];
		if (!subject || !new RegExp(config.conventionalCommits.pattern).test(subject)) {
			throw new Error(
				'Agents must use a quoted conventional commit message with -m, e.g. git commit -m "fix(hooks): validate Astro edits".',
			);
		}
	}
}

function pre(payload) {
	const input = payload.tool_input;
	const command = typeof input === "object" ? (input?.command ?? input?.cmd ?? "") : "";
	if (["Bash", "exec_command", "shell_command"].includes(payload.tool_name)) {
		guardShell(command);
	}
	for (const path of candidates(payload)) {
		if (config.sensitiveFiles.protectedPatterns.some((pattern) => new RegExp(pattern).test(path))) {
			throw new Error(
				"Direct edits to secrets, generated dependencies, Git internals, or lockfiles are protected. Use npm for dependency updates; ask the user before changing secrets.",
			);
		}
	}
}
const biome = resolve(root, "node_modules/.bin/biome");
const commentBudget = resolve(root, "scripts/check-comment-budget.mjs");

function check(files, format = false) {
	const paths = files.map((file) => `./${relative(realpathSync(root), file)}`);
	if (!paths.length) {
		return;
	}
	if (format) {
		run(biome, ["format", "--write", "--no-errors-on-unmatched", ...paths]);
	}
	run(biome, ["check", "--no-errors-on-unmatched", ...paths]);
	run(process.execPath, [commentBudget, ...paths]);
}

function stop(payload) {
	stopChanges(snapshotPath(payload, root), root, run, (files, removed) => {
		check(files);
		if ([...files, ...removed].some((file) => /\.(?:[cm]?tsx?|astro|jsonc?)$/.test(file))) {
			run("npm", ["run", "typecheck"], 90000);
		}
	});
}

const handlers = {
	PreToolUse: pre,
	PostToolUse: (payload) => check(eligibleFiles(payload, root), true),
	UserPromptSubmit: (payload) => snapshot(snapshotPath(payload, root), root, run),
	Stop: stop,
};

function failure(payload, reason) {
	if (payload?.hook_event_name === "PreToolUse") {
		return {
			hookSpecificOutput: {
				hookEventName: "PreToolUse",
				permissionDecision: "deny",
				permissionDecisionReason: reason,
			},
		};
	}
	if (payload?.hook_event_name === "Stop" && payload.stop_hook_active) {
		return { continue: false, stopReason: reason };
	}
	return { decision: "block", reason };
}

let payload;
try {
	payload = JSON.parse(readFileSync(0, "utf8"));
	const event = payload?.hook_event_name;
	if (!Object.hasOwn(handlers, event)) {
		throw new Error("Unexpected agent hook event.");
	}
	handlers[event](payload);
	console.log("{}");
} catch (error) {
	console.log(JSON.stringify(failure(payload, error.message)));
}
