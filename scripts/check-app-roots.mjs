import { execFileSync } from "node:child_process";
import { lstatSync } from "node:fs";
import { basename } from "node:path";

const entryFiles = new Set(["app.ts", "View.astro", "View.css", "client.ts"]);
// Include new files during local linting and respect the repository's ignore rules.
const paths = execFileSync(
	"git",
	["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", ":(glob)src/apps/*/*"],
	{ encoding: "utf8" },
);

for (const path of paths.split("\0").filter(Boolean)) {
	if (entryFiles.has(basename(path))) {
		continue;
	}
	// The index can still contain a file that was moved in the working tree.
	const entry = lstatSync(path, { throwIfNoEntry: false });
	if (entry && !entry.isDirectory()) {
		console.error(`Move ${path} into the feature folder that owns it.`);
		process.exitCode = 1;
	}
}
