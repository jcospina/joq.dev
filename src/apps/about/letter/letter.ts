// The letter's words live in letter.md: the greeting, sign-off, signature and current job in its
// front matter, the paragraphs in its body. Markdown links, emphasis and code render inside it.
import { Content, frontmatter } from "./letter.md";

function line(name: "greeting" | "signoff" | "signature" | "role" | "company") {
	const value: unknown = frontmatter[name];
	if (typeof value !== "string" || !value.trim()) {
		throw new Error(`src/apps/about/letter/letter.md needs a "${name}:" line in its front matter.`);
	}
	return value.trim();
}

export const Body = Content;
export const greeting = line("greeting");
export const signoff = line("signoff");
export const signature = line("signature");
export const role = line("role");
export const company = line("company");
