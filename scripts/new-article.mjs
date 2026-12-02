// Starts a draft article (AGENTS.md "Articles"). It has no `published` date: the pre-commit stamps
// one when the article is committed with draft: false, and refuses to commit it before then.
import { existsSync, writeFileSync } from "node:fs";

const title = process.argv.slice(2).join(" ").trim();
const slug = title
	.normalize("NFKD")
	.replace(/\p{M}/gu, "")
	.toLowerCase()
	.replace(/[^a-z0-9]+/g, "-")
	.replace(/^-|-$/g, "");
const path = `src/content/articles/${slug}.md`;
const yamlTitle = /^[\p{L}\p{N}][\p{L}\p{N} ,.!?'’()-]*$/u.test(title)
	? title
	: JSON.stringify(title);

if (!slug) {
	console.error('Usage: npm run new:article "Article title"');
	process.exitCode = 1;
} else if (existsSync(path)) {
	console.error(`${path} already exists. Pick another title or open that draft.`);
	process.exitCode = 1;
} else {
	writeFileSync(
		path,
		`---
title: ${yamlTitle}
description: TODO
draft: true
tags: []
# hero:
#   src: ../../assets/articles/${slug}/hero.webp
#   alt:
#   caption:
#   credit:
#   source:
---
`,
	);
	console.log(`Created ${path} as a draft. Set draft: false when it is ready to publish.`);
}
