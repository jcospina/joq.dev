import { JSDOM } from "jsdom";

// Split the rendered prose at the same headings as the contents rail.
export function wordCounts(html) {
	const content = JSDOM.fragment(html);
	for (const label of content.querySelectorAll(".note-reference,.note-back,[aria-hidden=true]")) {
		label.remove();
	}
	const sections = [""];
	function visit(node) {
		if (node.nodeType === 3) {
			sections[sections.length - 1] += node.textContent;
			return;
		}
		if (node.matches?.("h2[id],h3[id]")) {
			sections.push("");
		}
		for (const child of node.childNodes) {
			visit(child);
		}
		if (node.matches?.("p,div,h2,h3,li,figcaption,pre,br,td,blockquote")) {
			sections[sections.length - 1] += " ";
		}
	}
	visit(content);
	return sections.map(
		(section) => section.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length ?? 0,
	);
}
