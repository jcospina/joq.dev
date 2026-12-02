import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	cpSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";

const repo = resolve(import.meta.dirname, "../..");
const root = mkdtempSync(join(tmpdir(), "joq hooks "));
after(() => rmSync(root, { recursive: true, force: true }));
mkdirSync(join(root, "scripts"));
cpSync(join(repo, "scripts/hooks"), join(root, "scripts/hooks"), { recursive: true });
cpSync(join(repo, "scripts/biome"), join(root, "scripts/biome"), { recursive: true });
for (const script of ["check-comment-budget.mjs", "check-articles.mjs"]) {
	cpSync(join(repo, "scripts", script), join(root, "scripts", script));
}
cpSync(join(repo, "biome.json"), join(root, "biome.json"));
cpSync(join(repo, ".gitignore"), join(root, ".gitignore"));
symlinkSync(join(repo, "node_modules"), join(root, "node_modules"));
function command(bin, args, options = {}) {
	return spawnSync(bin, args, { cwd: root, encoding: "utf8", ...options });
}
function git(...args) {
	const result = command("git", args);
	assert.equal(result.status, 0, result.stderr);
	return result.stdout;
}
git("init", "-q");
git("config", "user.name", "Hook Test");
git("config", "user.email", "hooks@example.invalid");
function hook(tool_input, tool_name = "Write", event = "PostToolUse", cwd = root) {
	const result = command(process.execPath, [join(root, "scripts/hooks/agent.mjs")], {
		cwd,
		input: JSON.stringify({
			tool_input,
			tool_name,
			hook_event_name: event,
			cwd,
			session_id: "hook-regression",
		}),
	});
	assert.equal(result.status, 0, result.stderr);
	/** @type {unknown} */
	const output = JSON.parse(result.stdout);
	assert.ok(output && typeof output === "object");
	return { ...output };
}
test("formats Astro and mjs patches, including moves, spaces and nested cwd", () => {
	mkdirSync(join(root, "nested"));
	writeFileSync(
		join(root, "nested/page file.astro"),
		'---\nconst title="Hello"\n---\n<h1>{title}</h1>',
	);
	writeFileSync(join(root, "nested/new.mjs"), "export const value=1");
	const result = hook(
		{
			command:
				"*** Begin Patch\n*** Update File: old.mjs\n*** Move to: new.mjs\n*** Add File: page file.astro\n*** Delete File: gone.ts\n*** End Patch",
		},
		"apply_patch",
		"PostToolUse",
		join(root, "nested"),
	);
	assert.deepEqual(result, {});
	assert.match(readFileSync(join(root, "nested/new.mjs"), "utf8"), /value = 1;/);
	assert.match(readFileSync(join(root, "nested/page file.astro"), "utf8"), /title = "Hello";/);
});
test("reports lint failures after formatting", () => {
	writeFileSync(join(root, "bad.ts"), "debugger;");
	assert.equal(hook({ file_path: "bad.ts" }).decision, "block");
});
test("reports comments over budget after an edit", () => {
	writeFileSync(join(root, "wordy.ts"), "export const a = 1;\n// one\n// two\n// three\nf();\n");
	const result = hook({ file_path: "wordy.ts" });
	assert.equal(result.decision, "block");
	assert.match(result.reason, /wordy\.ts:2 comment runs 3 lines, budget 2/);
	rmSync(join(root, "wordy.ts"));
});
test("checks shell writes at Stop and keeps the baseline through retries", () => {
	const preexisting = join(root, "existing.mjs");
	const changed = join(root, "shell-written.mjs");
	writeFileSync(preexisting, "debugger;");
	assert.deepEqual(hook({}, "", "UserPromptSubmit"), {});
	assert.deepEqual(hook({}, "", "Stop"), {});
	assert.deepEqual(hook({}, "", "UserPromptSubmit"), {});
	writeFileSync(changed, "export const value=1");
	const firstCheck = hook({}, "", "Stop");
	assert.equal(firstCheck.decision, "block");
	assert.match(firstCheck.reason, /shell-written/);
	assert.doesNotMatch(firstCheck.reason, /existing/);
	assert.equal(readFileSync(changed, "utf8"), "export const value=1");
	assert.deepEqual(hook({}, "", "UserPromptSubmit"), {});
	assert.equal(hook({}, "", "Stop").decision, "block");
	writeFileSync(changed, "export const value = 1;\n");
	assert.deepEqual(hook({}, "", "Stop"), {});
	rmSync(preexisting);
	rmSync(changed);
});

test("does not touch ignored files or symlinks outside the repository", () => {
	mkdirSync(join(root, "dist"));
	writeFileSync(join(root, "dist/ignored.ts"), "export const x=1");
	symlinkSync(join(repo, "astro.config.mjs"), join(root, "outside.mjs"));
	assert.deepEqual(hook({ paths: ["dist/ignored.ts", "outside.mjs", "missing.ts"] }), {});
	assert.equal(readFileSync(join(root, "dist/ignored.ts"), "utf8"), "export const x=1");
});
test("pre-tool policies cover Codex shell input and protected patch paths", () => {
	for (const cmd of [
		"git commit --no-verify",
		"HUSKY=0 git commit",
		"cd src && pnpm install",
		"git reset --hard",
	]) {
		assert.equal(hook({ cmd }, "Bash", "PreToolUse").hookSpecificOutput.permissionDecision, "deny");
	}
	assert.deepEqual(hook({ command: "git switch -c codex/hooks" }, "Bash", "PreToolUse"), {});
	assert.deepEqual(hook({ file_path: ".env.example" }, "Write", "PreToolUse"), {});
	assert.equal(
		hook({ command: "*** Update File: .env.local\n" }, "apply_patch", "PreToolUse")
			.hookSpecificOutput.permissionDecision,
		"deny",
	);
});
test("missing local Biome is a visible failure", () => {
	rmSync(join(root, "node_modules"));
	try {
		assert.equal(hook({ file_path: "bad.ts" }).decision, "block");
	} finally {
		symlinkSync(join(repo, "node_modules"), join(root, "node_modules"));
	}
});
test("both agent configs register one ordered runner", () => {
	for (const file of [".claude/settings.json", ".codex/hooks.json"]) {
		const { hooks } = JSON.parse(readFileSync(join(repo, file), "utf8"));
		for (const event of ["PreToolUse", "PostToolUse"]) {
			assert.equal(hooks[event].length, 1);
			assert.match("apply_patch", new RegExp(hooks[event][0].matcher));
			assert.equal(hooks[event][0].hooks.length, 1);
		}
		for (const event of ["UserPromptSubmit", "Stop"]) {
			assert.equal(hooks[event][0].hooks[0].command, hooks.PostToolUse[0].hooks[0].command);
		}
	}
});
test("agent hooks require conventional messages while direct Git commits accept free text", () => {
	for (const tool of ["Bash", "exec_command", "shell_command"]) {
		for (const cmd of ['git commit -m "bad message"', "git commit -F message.txt", "git commit"]) {
			assert.equal(hook({ cmd }, tool, "PreToolUse").hookSpecificOutput.permissionDecision, "deny");
		}
		for (const command of [
			'git commit -m "fix(hooks): validate edits"',
			"git commit --message='chore: update hooks'",
		]) {
			assert.deepEqual(hook({ command }, tool, "PreToolUse"), {});
		}
	}
	assert.equal(command("git", ["config", "--get", "core.hooksPath"]).status, 1);
	assert.throws(() => readFileSync(join(repo, ".husky/commit-msg")), { code: "ENOENT" });
	git("add", "biome.json");
	git("commit", "-qm", "any message I like");
});
function lintStaged() {
	const { "lint-staged": config } = JSON.parse(readFileSync(join(repo, "package.json"), "utf8"));
	writeFileSync(join(root, "lint-staged.config.json"), JSON.stringify(config));
	return command(
		process.execPath,
		[
			join(repo, "node_modules/lint-staged/bin/lint-staged.js"),
			"--config",
			"lint-staged.config.json",
		],
		{ env: { ...process.env, PATH: `${join(repo, "node_modules/.bin")}:${process.env.PATH}` } },
	);
}
test("lint-staged formats only staged content and restores unstaged edits", () => {
	writeFileSync(
		join(root, "partial.mjs"),
		"export const staged = 1;\n\nexport const unstaged = 1;\n",
	);
	git("add", "partial.mjs");
	git("commit", "-qm", "test: add partial fixture");
	writeFileSync(
		join(root, "partial.mjs"),
		"export const staged=2;\n\nexport const unstaged = 1;\n",
	);
	git("add", "partial.mjs");
	writeFileSync(
		join(root, "partial.mjs"),
		"export const staged=2;\n\nexport const unstaged = 3;\n",
	);
	const result = lintStaged();
	assert.equal(result.status, 0, result.stdout + result.stderr);
	assert.equal(
		git("show", ":partial.mjs"),
		"export const staged = 2;\n\nexport const unstaged = 1;\n",
	);
	assert.match(readFileSync(join(root, "partial.mjs"), "utf8"), /unstaged = 3/);
	writeFileSync(join(root, "invalid.ts"), "debugger;\n");
	git("add", "invalid.ts");
	assert.notEqual(lintStaged().status, 0);
});
test("lint-staged stamps the commit day on published articles and refuses drafts", () => {
	git("rm", "-q", "--cached", "invalid.ts");
	mkdirSync(join(root, "src/content/articles"), { recursive: true });
	const ready = "src/content/articles/ready.md";
	writeFileSync(join(root, ready), "---\ntitle: Ready\ndraft: false\n---\n\nBody.\n");
	git("add", ready);
	const stamped = lintStaged();
	assert.equal(stamped.status, 0, stamped.stdout + stamped.stderr);
	assert.match(git("show", `:${ready}`), /^published: \d{4}-\d{2}-\d{2}\ndraft: false$/m);
	const draft = "src/content/articles/draft.md";
	writeFileSync(join(root, draft), "---\ntitle: Draft\ndraft: true\n---\n\nBody.\n");
	git("add", draft);
	const refused = lintStaged();
	assert.notEqual(refused.status, 0);
	assert.match(refused.stdout + refused.stderr, /draft\.md is a draft/);
});
