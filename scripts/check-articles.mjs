// Articles (AGENTS.md "Articles"): drafts never leave the author's machine, and `published` is the
// day an article is committed with `draft: false`. With --stamp, lint-staged hands over the staged
// files: drafts are refused and a missing date is filled in. Without it, every tracked article must
// already be published and dated, which catches commits that skipped the hook.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { relative } from "node:path";

const stamping = process.argv[2] === "--stamp";
const files = stamping
	? process.argv
			.slice(3)
			.filter((file) => existsSync(file))
			.map((file) => relative(process.cwd(), realpathSync(file)))
	: execFileSync("git", ["ls-files", "--cached", "-z", "--", "src/content/articles"], {
			encoding: "utf8",
		}).split("\0");

const fail = (message) => {
	console.error(message);
	process.exitCode = 1;
};
const now = new Date();
const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
	.map((part) => String(part).padStart(2, "0"))
	.join("-");
const frontmatter = /^(---\r?\n)([\s\S]*?)(\r?\n---)/;
const stampToday = (yaml) =>
	/^published:/m.test(yaml)
		? yaml.replace(/^published:.*$/m, `published: ${today}`)
		: yaml.replace(/^draft:/m, `published: ${today}\ndraft:`);

for (const path of files.filter((file) => /^src\/content\/articles\/[^/]+\.md$/.test(file))) {
	if (!existsSync(path)) {
		continue;
	}
	const source = readFileSync(path, "utf8");
	const yaml = source.match(frontmatter)?.[2] ?? "";
	const dated = /^published:[ \t]*[^\s#]/m.test(yaml);
	if (!/^draft:[ \t]*false[ \t]*(?:#.*)?$/im.test(yaml)) {
		fail(
			stamping
				? `${path} is a draft, and drafts stay on the author's machine. Unstage it with \`git restore --staged ${path}\` and commit the rest. Do not set draft: false to get past this: only the author publishes.`
				: `${path} is tracked as a draft. Remove it from Git with \`git rm --cached ${path}\`, or set draft: false if it is ready.`,
		);
	} else if (!dated && stamping) {
		writeFileSync(
			path,
			source.replace(frontmatter, (_, open, _yaml, close) => open + stampToday(yaml) + close),
		);
	} else if (!dated) {
		fail(`${path} is published without a date. Add published: YYYY-MM-DD.`);
	}
}
