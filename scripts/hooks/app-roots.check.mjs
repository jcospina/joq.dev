import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";

test("app roots reserve entry filenames and allow app-defined feature folders", (t) => {
	const cwd = mkdtempSync(join(tmpdir(), "joq-app-roots-"));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	execFileSync("git", ["init", "--quiet"], { cwd });
	const script = resolve(import.meta.dirname, "../check-app-roots.mjs");
	const lint = () => spawnSync(process.execPath, [script], { cwd, encoding: "utf8" });
	for (const path of [
		"src/apps/catalog.ts",
		"src/apps/reader/app.ts",
		"src/apps/reader/View.astro",
		"src/apps/reader/View.css",
		"src/apps/reader/client.ts",
		"src/apps/reader/controls/button.ts",
		"src/apps/game/physics/collisions.test.ts",
		"src/apps/game/player.ts",
		"src/apps/game/sprite.png",
	]) {
		const file = join(cwd, path);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, "");
	}
	execFileSync("git", ["add", "src/apps/game/player.ts"], { cwd });
	const invalid = lint();
	assert.equal(invalid.status, 1, invalid.stderr);
	assert.match(invalid.stderr, /Move src\/apps\/game\/player\.ts into the feature folder/);
	assert.match(invalid.stderr, /Move src\/apps\/game\/sprite\.png into the feature folder/);

	for (const name of ["player.ts", "sprite.png"]) {
		renameSync(join(cwd, "src/apps/game", name), join(cwd, "src/apps/game/physics", name));
	}
	const valid = lint();
	assert.equal(valid.status, 0, valid.stderr);
});
