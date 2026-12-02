// Pandoc-style inline footnotes, `^[note text]`, become ordinary GFM footnotes, so they number and
// render alongside `[^label]` notes. GFM leaves `^[` as literal text, split around any markup inside.
import type {
	Delete,
	Emphasis,
	FootnoteDefinition,
	FootnoteReference,
	Heading,
	Paragraph,
	PhrasingContent,
	Strong,
	TableCell,
} from "mdast";
import { defineMdastPlugin, type MdastVisitorContext } from "satteri";

type Cite = (content: PhrasingContent[]) => FootnoteReference;

interface Scan {
	cite: Cite;
	result: PhrasingContent[];
	note?: PhrasingContent[] | undefined;
	depth: number;
}

function isContainer(node: PhrasingContent): node is Emphasis | Strong | Delete {
	return node.type === "emphasis" || node.type === "strong" || node.type === "delete";
}

function addText(target: PhrasingContent[], value: string) {
	if (value) {
		target.push({ type: "text", value });
	}
}

function open(scan: Scan, value: string) {
	const start = value.indexOf("^[");
	if (start < 0) {
		addText(scan.result, value);
		return "";
	}
	addText(scan.result, value.slice(0, start));
	scan.note = [];
	scan.depth = 0;
	return value.slice(start + 2);
}

// Brackets inside the note nest, so `^[see [1]]` closes at the second `]`.
function closing(value: string, scan: Scan) {
	for (let index = 0; index < value.length; index++) {
		if (value[index] === "[") {
			scan.depth++;
		} else if (value[index] === "]" && scan.depth-- === 0) {
			return index;
		}
	}
	return -1;
}

function close(scan: Scan, note: PhrasingContent[], value: string) {
	const end = closing(value, scan);
	addText(note, end < 0 ? value : value.slice(0, end));
	if (end < 0) {
		return "";
	}
	scan.note = undefined;
	if (note.length > 0) {
		scan.result.push(scan.cite(note));
	} else {
		addText(scan.result, "^[]");
	}
	return value.slice(end + 1);
}

function visit(scan: Scan, child: PhrasingContent) {
	if (child.type === "text") {
		let rest = child.value;
		while (rest) {
			rest = scan.note ? close(scan, scan.note, rest) : open(scan, rest);
		}
	} else if (scan.note) {
		scan.note.push(child);
	} else if (isContainer(child)) {
		scan.result.push({ ...child, children: split(child.children, scan.cite) });
	} else {
		scan.result.push(child);
	}
}

function split(children: readonly PhrasingContent[], cite: Cite) {
	const scan: Scan = { cite, result: [], depth: 0 };
	for (const child of children) {
		visit(scan, child);
	}
	if (scan.note) {
		addText(scan.result, "^[");
		scan.result.push(...scan.note);
	}
	return scan.result;
}

export const inlineFootnotes = () => {
	const notes: FootnoteDefinition[] = [];
	const cite: Cite = (content) => {
		const identifier = `inline-${notes.length + 1}`;
		notes.push({
			type: "footnoteDefinition",
			identifier,
			label: identifier,
			children: [{ type: "paragraph", children: content }],
		});
		return { type: "footnoteReference", identifier, label: identifier };
	};
	const rewrite = (node: Readonly<Paragraph | Heading | TableCell>, ctx: MdastVisitorContext) => {
		if (ctx.textContent(node).includes("^[")) {
			ctx.setField(node, "children", split(node.children, cite));
		}
	};
	return defineMdastPlugin({
		name: "inline-footnotes",
		paragraph: rewrite,
		heading: rewrite,
		tableCell: rewrite,
		after(root, ctx) {
			if (notes.length > 0) {
				ctx.appendChild(root, notes);
			}
		},
	});
};
