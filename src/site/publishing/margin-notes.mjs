import { defineHastPlugin } from "satteri";

/** Transform only a blockquote's leading [!MARGIN] marker; preserve its Markdown children. */
export const marginNotes = defineHastPlugin({
	name: "margin-notes",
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
