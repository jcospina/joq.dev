// Emoji are colour glyphs. The light field paints text by clipping an ink gradient to the glyph
// shapes, which would flatten an emoji into a one-colour silhouette. Each emoji is set apart in a
// span[data-lit-emoji] before text is painted, and illumination.css lets that span keep its colours.

/** Every emoji Unicode recommends (RGI), matched whole: flags, keycaps, skin tones and ZWJ sequences. */
export const emojiPattern = createPattern();

function createPattern() {
	try {
		// biome-ignore lint/complexity/useRegexLiterals: a v-flag literal would stop older browsers parsing this module; built at runtime they reach the fallback.
		return new RegExp("\\p{RGI_Emoji}", "gv");
	} catch {
		return fallbackEmojiPattern();
	}
}

/**
 * Before Safari 17, Chrome 112 and Firefox 116: the common shapes, still never bare digits, # or *,
 * and never text-style symbols such as © unless they ask for emoji presentation.
 */
export function fallbackEmojiPattern() {
	const glyph = "(?:\\p{Emoji_Presentation}|\\p{Extended_Pictographic}\\uFE0F)\\p{Emoji_Modifier}?";
	return new RegExp(
		`\\p{Regional_Indicator}{2}|[#*0-9]\\uFE0F?\\u20E3|${glyph}(?:\\u200D${glyph})*`,
		"gu",
	);
}

const skipped = "[data-lit-emoji],svg,textarea,select,script,style,output,.sr-only";

// Every emoji either pattern matches holds an emoji-presentation character, VS16 or a keycap mark.
// WebKit runs the full pattern about 200 times slower, so plain text never reaches it.
const emojiHint = /\p{Emoji_Presentation}|\uFE0F|\u20E3/u;

/** Wraps each emoji in the text under `root` in its own span. Running it again changes nothing. */
export function isolateEmoji(root: Element) {
	for (const node of textWithEmoji(root)) {
		node.replaceWith(splitEmoji(node.data));
	}
}

function textWithEmoji(root: Element) {
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT),
		nodes: Text[] = [];
	while (walker.nextNode()) {
		const node = walker.currentNode as Text;
		if (
			emojiHint.test(node.data) &&
			node.data.search(emojiPattern) !== -1 &&
			!node.parentElement?.closest(skipped)
		) {
			nodes.push(node);
		}
	}
	return nodes;
}

function splitEmoji(text: string) {
	const parts = document.createDocumentFragment();
	let last = 0;
	for (const match of text.matchAll(emojiPattern)) {
		const index = match.index ?? last;
		parts.append(text.slice(last, index));
		const span = document.createElement("span");
		span.dataset.litEmoji = "";
		span.textContent = match[0];
		parts.append(span);
		last = index + match[0].length;
	}
	parts.append(text.slice(last));
	// Drop the empty text a match at either end leaves behind.
	for (const child of [...parts.childNodes]) {
		if (child.nodeType === Node.TEXT_NODE && !child.textContent) {
			child.remove();
		}
	}
	return parts;
}
