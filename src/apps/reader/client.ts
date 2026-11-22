import { bindContents } from "./contents";
import { bindReadingControls } from "./reading-controls";
import { bindWaypoints } from "./waypoints";
import { bindReaderWindowActions } from "./window-actions";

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
	bindContents(node, controller.signal);
	bindReaderWindowActions(node, controller.signal);
	bindReadingControls(node, controller.signal);
	bindWaypoints(node, controller.signal);
	return () => controller.abort();
}
