import { observeAppLayout } from "../../site/app-layout";
import { query } from "../../site/dom";
import { bindReadingControls } from "./controls/reading-controls";
import { bindContents } from "./navigation/contents";
import { bindWaypoints } from "./navigation/waypoints";

// Register only reader surfaces; the desktop already owns the slider, scroll
// tracking and window-relative geometry for this light field.
function bindArticleLight(reader: HTMLElement) {
	for (const surface of reader.querySelectorAll<HTMLElement>(".article-body pre")) {
		surface.dataset.litSurface = "";
		surface.dataset.litScheme = "";
	}
	// Light skips .sr-only text, and the footnote label is only styled visible.
	const footnoteLabel = reader.querySelector<HTMLElement>(".footnotes > h2");
	if (footnoteLabel) {
		footnoteLabel.dataset.litInk = "";
	}
	for (const token of reader.querySelectorAll<HTMLElement>(".astro-code span[style]")) {
		if (token.style.color) {
			token.style.setProperty("--syntax-pigment", token.style.color);
		}
	}
}

export function mount(node: HTMLElement) {
	bindArticleLight(node);
	const controller = new AbortController();
	const layoutContents = bindContents(node, controller.signal);
	const mountToolbar = bindReadingControls(node, controller.signal);
	bindWaypoints(node, controller.signal);
	const stopLayout = observeAppLayout(query(".article-document", node), (mobile) => {
		node.dataset.spread = mobile ? "compact" : "wide";
		layoutContents?.(mobile);
	});
	return {
		mountToolbar,
		destroy() {
			stopLayout();
			controller.abort();
			delete node.dataset.spread;
		},
	};
}
