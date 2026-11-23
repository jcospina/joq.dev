import type { Element, ElementContent, Nodes, Root, RootContent, Text } from "hast";
import { defineHastPlugin, type HastVisitorContext } from "satteri";

interface NoteState {
	hasNotes: boolean;
	ids: Set<string>;
	entries: Element[];
}

function element(
	tagName: string,
	properties: Element["properties"],
	children: ElementContent[],
): Element {
	return { type: "element", tagName, properties, children };
}

function label(value: string): Text {
	return { type: "text", value };
}

// A colon keeps generated anchors separate from Markdown heading slugs.
function uniqueId(base: string, used: Set<string>) {
	let id = base;
	while (used.has(id)) {
		id += "-";
	}
	used.add(id);
	return id;
}

function isNote(node: Element) {
	const classes = node.properties.className;
	return (
		node.tagName === "aside" &&
		(Array.isArray(classes) || typeof classes === "string") &&
		classes.includes("margin-note")
	);
}

function inspect(node: Nodes, state: NoteState) {
	if (node.type === "element" && typeof node.properties.id === "string") {
		state.ids.add(node.properties.id);
	}
	if (node.type === "element" && isNote(node)) {
		state.hasNotes = true;
	}
	for (const child of "children" in node ? node.children : []) {
		inspect(child, state);
	}
}

function makeNote(node: Element, state: NoteState) {
	const number = state.entries.length + 1;
	const id = uniqueId(`endnote:${number}`, state.ids);
	const source = uniqueId(`reference:${number}`, state.ids);
	const reference = element(
		"a",
		{
			className: ["note-reference"],
			role: "doc-noteref",
			href: `#${id}`,
			id: source,
			ariaLabel: `Read note ${number}`,
		},
		[label(String(number))],
	);
	const back = element(
		"a",
		{
			className: ["note-back"],
			role: "doc-backlink",
			href: `#${source}`,
			ariaLabel: `Back to passage ${number}`,
		},
		[label("Back to passage")],
	);
	const numeral = element("span", { className: ["note-number"], ariaHidden: "true" }, [
		label(String(number)),
	]);
	const copy = element("div", { className: ["note-copy"] }, []);
	state.entries.push(
		element(
			"aside",
			{ className: ["margin-note"], id, tabIndex: -1, ariaLabel: `Endnote ${number}` },
			[numeral, copy, back],
		),
	);
	copy.children = collectChildren(node.children, state);
	return reference;
}

function paragraphChildren(node: RootContent | undefined) {
	return node?.type === "element" && node.tagName === "p" ? node.children : undefined;
}

function collectChildren(children: ElementContent[], state: NoteState): ElementContent[];
function collectChildren(children: RootContent[], state: NoteState): RootContent[];
function collectChildren(children: RootContent[], state: NoteState): RootContent[] {
	const result: RootContent[] = [];
	let previous: RootContent | undefined;
	for (const node of children) {
		if (node.type === "element" && isNote(node)) {
			const target = paragraphChildren(previous) ?? result;
			target.push(makeNote(node, state));
			continue;
		}
		const child =
			"children" in node ? { ...node, children: collectChildren(node.children, state) } : node;
		result.push(child);
		if (node.type !== "text" || node.value.trim()) {
			previous = child;
		}
	}
	return result;
}

function collect(root: Readonly<Root>, ctx: HastVisitorContext) {
	const state: NoteState = { hasNotes: false, ids: new Set(), entries: [] };
	inspect(root, state);
	if (!state.hasNotes) {
		return;
	}
	const children = collectChildren(root.children, state);
	const heading = element("h2", { className: ["endnotes-title"] }, [label("Notes")]);
	children.push(
		element(
			"section",
			{ className: ["collected-notes"], role: "doc-endnotes", ariaLabel: "Endnotes" },
			[heading, ...state.entries],
		),
	);
	ctx.setField(root, "children", children);
}

/** Transform only a blockquote's leading [!MARGIN] marker; preserve its Markdown children. */
export const classicEndnotes = defineHastPlugin({
	name: "classic-endnotes",
	after: collect,
	element: {
		filter: ["blockquote"],
		visit(node, ctx) {
			const paragraph = node.children.find((child) => child.type === "element");
			if (paragraph?.type !== "element" || paragraph.tagName !== "p") {
				return;
			}
			const first = paragraph.children[0];
			if (first?.type !== "text" || !/^\[!MARGIN\](?:\r?\n|$)/.test(first.value)) {
				return;
			}
			const remainder = first.value.replace(/^\[!MARGIN\](?:\r?\n)?/, "");
			ctx.setField(node, "tagName", "aside");
			ctx.setProperty(node, "className", ["margin-note"]);
			ctx.setProperty(node, "ariaLabel", "Margin note");
			if (paragraph.children.length === 1 && !remainder.trim()) {
				ctx.removeNode(paragraph);
			} else {
				ctx.setField(first, "value", remainder);
			}
		},
	},
});
