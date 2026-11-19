import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { workspaceFiles } from "./files.mjs";

function hash(data) {
	return createHash("sha256").update(data).digest("hex");
}

export function snapshotPath(payload, root) {
	if (typeof payload.session_id !== "string" || !payload.session_id) {
		throw new Error("Agent turn hooks require a session ID.");
	}
	return join(tmpdir(), `joq-agent-${hash(JSON.stringify([root, payload.session_id]))}.json`);
}

function fingerprints(root, run) {
	const paths = run("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);
	const files = workspaceFiles(paths.split("\0").filter(Boolean), root);
	return files.map((file) => [file, hash(readFileSync(file))]);
}

export function snapshot(path, root, run) {
	// Retain the baseline if the agent is continuing after a failed or interrupted check.
	if (existsSync(path)) {
		return;
	}
	const temporary = `${path}.${randomUUID()}`;
	try {
		writeFileSync(temporary, JSON.stringify(fingerprints(root, run)), { flag: "wx", mode: 0o600 });
		renameSync(temporary, path);
	} finally {
		rmSync(temporary, { force: true });
	}
}

export function stopChanges(path, root, run, check) {
	if (!existsSync(path)) {
		return;
	}
	const baseline = new Map(JSON.parse(readFileSync(path, "utf8")));
	const current = new Map(fingerprints(root, run));
	const changed = [...current].filter(([file, digest]) => baseline.get(file) !== digest);
	const removed = [...baseline.keys()].filter((file) => !current.has(file));
	check(
		changed.map(([file]) => file),
		removed,
	);
	rmSync(path, { force: true });
}
