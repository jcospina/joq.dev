import { defineHastPlugin } from "satteri";

function element(tagName, properties, children) {
	return { type: "element", tagName, properties, children };
}

function label(value) {
	return { type: "text", value };
}

// A colon keeps generated anchors separate from Markdown heading slugs.
function uniqueId(base, used) {
	let id = base;
	while (used.has(id)) {
		id += "-";
	}
	used.add(id);
	return id;
}

function isNote(node) {
	return node.tagName === "aside" && node.properties.className?.includes("margin-note");
}

function inspect(node, state) {
	if (node.properties?.id) {
		state.ids.add(node.properties.id);
	}
	if (isNote(node)) {
		state.hasNotes = true;
	}
	for (const child of node.children ?? []) {
		inspect(child, state);
	}
}

function makeNote(node, state) {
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

function collectChildren(children, state) {
	const result = [];
	let previous;
	for (const node of children) {
		if (isNote(node)) {
			const ref = makeNote(node, state);
			if (previous?.tagName === "p") {
				previous.children.push(ref);
			} else {
				result.push(ref);
			}
			continue;
		}
		const child = node.children
			? { ...node, children: collectChildren(node.children, state) }
			: node;
		result.push(child);
		if (node.type !== "text" || node.value.trim()) {
			previous = child;
		}
	}
	return result;
}

function collect(root, ctx) {
	const state = { hasNotes: false, ids: new Set(), entries: [] };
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
