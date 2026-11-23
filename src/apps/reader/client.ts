import { observeAppLayout } from "../../site/app-layout";
import { bindReaderWindowActions } from "../../site/desktop/reader-frame";
import { query } from "../../site/dom";
import { bindReadingControls } from "./controls/reading-controls";
import { bindContents } from "./navigation/contents";
import { bindWaypoints } from "./navigation/waypoints";

// Register only reader surfaces; the desktop already owns the slider, scroll
// tracking and window-relative geometry for this light field.
function bindArticleLight(reader: HTMLElement) {
	for (const surface of reader.querySelectorAll<HTMLElement>(".article-body pre, .margin-note")) {
		surface.dataset.litSurface = "";
		surface.dataset.litScheme = "";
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
	bindReaderWindowActions(node, controller.signal);
	const controls = bindReadingControls(node, controller.signal);
	bindWaypoints(node, controller.signal);
	const stopLayout = observeAppLayout(query(".article-document", node), (mobile) => {
		node.dataset.spread = mobile ? "compact" : "wide";
		layoutContents?.(mobile);
		controls.place();
	});
	return {
		mountToolbar: controls.mountToolbar,
		destroy() {
			stopLayout();
			controller.abort();
			delete node.dataset.spread;
		},
	};
}
