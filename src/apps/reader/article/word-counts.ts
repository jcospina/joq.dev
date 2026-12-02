import { JSDOM } from "jsdom";

function isElement(node: Node): node is Element {
	return node.nodeType === 1;
}

function isText(node: Node): node is Text {
	return node.nodeType === 3;
}

// Split the rendered prose at the same headings as the contents rail.
export function wordCounts(html: string): number[] {
	const content = JSDOM.fragment(html);
	for (const label of content.querySelectorAll(
		"[data-footnote-ref],[data-footnote-backref],[aria-hidden=true]",
	)) {
		label.remove();
	}
	const sections: string[] = [];
	let section = "";
	function visit(node: Node) {
		if (isText(node)) {
			section += node.data;
			return;
		}
		const element = isElement(node) ? node : undefined;
		if (element?.matches("h2[id],h3[id]")) {
			sections.push(section);
			section = "";
		}
		for (const child of node.childNodes) {
			visit(child);
		}
		if (element?.matches("p,div,h2,h3,li,figcaption,pre,br,td,blockquote")) {
			section += " ";
		}
	}
	visit(content);
	sections.push(section);
	return sections.map(
		(section) => section.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length ?? 0,
	);
}
