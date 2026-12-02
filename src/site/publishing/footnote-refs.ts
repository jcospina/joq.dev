// A footnote number sits against the word it annotates, as in print. Spaces written before
// `[^label]` or `^[note]` would strand it between two words, so they go.
import { defineMdastPlugin } from "satteri";

export const attachFootnoteRefs = () =>
	defineMdastPlugin({
		name: "attach-footnote-refs",
		footnoteReference(node, ctx) {
			const index = ctx.indexOf(node);
			const before = index ? ctx.parent(node).children[index - 1] : undefined;
			if (before?.type !== "text") {
				return;
			}
			const value = before.value.trimEnd();
			if (value === before.value) {
				return;
			}
			if (value) {
				ctx.setField(before, "value", value);
			} else {
				ctx.removeNode(before);
			}
		},
	});
