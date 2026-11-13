import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { candidates, eligibleFiles } from "./files.mjs";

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
	if (result.error || result.status !== 0)
		throw new Error(
			`${command} failed: ${result.error?.message ?? ""}\n${result.stdout ?? ""}\n${result.stderr ?? ""}`.slice(
				-12000,
			),
		);
	return result.stdout;
}
function pre(payload) {
	const input = payload.tool_input;
	const command = typeof input === "object" ? (input?.command ?? input?.cmd ?? "") : "";
	if (["Bash", "exec_command", "shell_command"].includes(payload.tool_name)) {
		if (/(?:--no-verify|\bHUSKY\s*=\s*['"]?0\b|core\.hooksPath\s*=)/.test(command))
			throw new Error("Do not bypass Git hooks. Fix the failing check and retry.");
		if (/(?:^|[\s;&|()])(?:bunx|bun|pnpm|yarn)(?:\s|$)/.test(command))
			throw new Error("Use this project's npm scripts and package-lock.json.");
		for (const pattern of config.dangerousCommands.blockedPatterns) {
			if (new RegExp(pattern, "i").test(command))
				throw new Error(
					"Destructive command matched repository policy. Review the intended operation with the user.",
				);
		}
		const branch = command.match(
			/\bgit\s+(?:checkout\s+-b|switch\s+(?:-c|--create))\s+['"]?([^\s'";]+)/,
		)?.[1];
		if (branch && !new RegExp(config.branchNaming.pattern).test(branch))
			throw new Error(
				"Use codex/<description> or a conventional branch prefix such as feat/ or fix/.",
			);
		if (config.conventionalCommits.enabled && /\bgit\s+commit\b/.test(command)) {
			const message = command.match(
				/\bgit\s+commit\b[^\n]*?\s(?:-m|--message)(?:\s+|=)(?:"([^"\n]*)"|'([^'\n]*)')/,
			);
			const subject = message?.[1] ?? message?.[2];
			if (!subject || !new RegExp(config.conventionalCommits.pattern).test(subject))
				throw new Error(
					'Agents must use a quoted conventional commit message with -m, e.g. git commit -m "fix(hooks): validate Astro edits".',
				);
		}
		if (/\bgh\s+pr\s+create\b/.test(command)) run("npm", ["run", "validate"], 300000);
	}
	for (const path of candidates(payload)) {
		if (config.sensitiveFiles.protectedPatterns.some((pattern) => new RegExp(pattern).test(path)))
			throw new Error(
				"Direct edits to secrets, generated dependencies, Git internals, or lockfiles are protected. Use npm for dependency updates; ask the user before changing secrets.",
			);
	}
}
function post(payload) {
	const files = eligibleFiles(payload, root).map(
		(file) => `./${relative(realpathSync(root), realpathSync(file))}`,
	);
	if (!files.length) return;
	const biome = resolve(root, "node_modules/.bin/biome");
	run(biome, ["format", "--write", "--no-errors-on-unmatched", ...files]);
	run(biome, ["check", "--no-errors-on-unmatched", ...files]);
}
let payload;
try {
	payload = JSON.parse(readFileSync(0, "utf8"));
	if (
		!payload ||
		typeof payload !== "object" ||
		!["PreToolUse", "PostToolUse"].includes(payload.hook_event_name)
	)
		throw new Error("Invalid hook payload: expected PreToolUse or PostToolUse.");
	if (payload.hook_event_name === "PreToolUse") pre(payload);
	else post(payload);
	console.log("{}");
} catch (error) {
	const reason = error.message;
	console.log(
		JSON.stringify(
			payload?.hook_event_name === "PreToolUse"
				? {
						hookSpecificOutput: {
							hookEventName: "PreToolUse",
							permissionDecision: "deny",
							permissionDecisionReason: reason,
						},
					}
				: { decision: "block", reason },
		),
	);
}
