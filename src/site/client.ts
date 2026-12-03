import "../components/controls/dropdown";
import { mountScrollbars } from "./appearance/scrollbars";
import { query } from "./dom";
import { keepLabLinks, mountLabReview } from "./lab";
import { mobileViewport } from "./viewport";

export async function mountSite() {
	const html = document.documentElement;
	const area = query("#desktop");
	keepLabLinks(document);
	const viewport = matchMedia(mobileViewport);
	const live = html.hasAttribute("data-live-site");
	const mobile = live && viewport.matches;
	const lifetime = new AbortController();
	const options = { signal: lifetime.signal };
	let unmount: (() => void) | undefined;
	function dispose() {
		lifetime.abort();
		unmount?.();
	}
	function syncViewport() {
		if (mobile !== viewport.matches) {
			// Stop geometry writes before a narrow viewport can shrink the rectangles in history.state.
			dispose();
			location.reload();
		}
	}
	if (live) {
		viewport.addEventListener("change", syncViewport, options);
		window.addEventListener("pageshow", syncViewport, options);
	}
	window.addEventListener(
		"pagehide",
		(event) => {
			if (!event.persisted) {
				dispose();
			}
		},
		options,
	);
	// Both shells: windows and panes on desktop, the document on mobile.
	mountScrollbars(lifetime.signal);
	html.dataset.desktopMounting = "";
	try {
		const shell = mobile ? await import("./mobile/client") : await import("./desktop/client");
		if (!lifetime.signal.aborted) {
			unmount = shell.mount(query(".world"), area);
			void mountLabReview(query(".world"), lifetime.signal);
		}
	} catch (error) {
		dispose();
		delete html.dataset.desktopStart;
		delete html.dataset.desktopMounting;
		throw error;
	}
}
