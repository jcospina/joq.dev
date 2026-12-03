import { afterLoadIdle, fetchFragment } from "../idle";
import { isRecord } from "../objects";

// The loading and error windows come from /fragments/window-templates/ once the page idles, or when
// a window starts loading first. A failed load waits for them; if they never arrive, it shows plain.
export const windowTemplatesPath = "/fragments/window-templates/";

type Loader<Args extends unknown[], Result> = (...args: Args) => Promise<Result>;

export function lazyWindowTemplates(document: Document) {
	const controller = new AbortController();
	const windowTemplate = document.createElement("template");
	const errorTemplate = document.createElement("template");
	let frames: Record<string, unknown> = {};
	let filling: Promise<void> | undefined;
	const fill = async () => {
		const fragment = await fetchFragment(windowTemplatesPath, document, controller.signal);
		copy(fragment.querySelector("#window-template"), windowTemplate);
		copy(fragment.querySelector("#window-error-template"), errorTemplate);
		const parsed: unknown = JSON.parse(
			fragment.querySelector("#window-frames")?.textContent || "{}",
		);
		frames = isRecord(parsed) ? parsed : {};
		document.documentElement.dataset.windowTemplates = "ready";
	};
	// One request per page; a failed one keeps the fallbacks until the next page load.
	const request = () => {
		filling ??= fill().catch(() => undefined);
		return filling;
	};
	afterLoadIdle(request, controller.signal);
	return {
		windowTemplate,
		errorTemplate,
		frame(view: string | undefined) {
			const frame = view === undefined ? undefined : frames[view];
			return typeof frame === "string" ? frame : undefined;
		},
		/** Wraps the desktop's page loader so a window that loads early brings the templates with it. */
		loading<Args extends unknown[], Result>(load: Loader<Args, Result>): Loader<Args, Result> {
			return async (...args) => {
				request();
				try {
					return await load(...args);
				} catch (error) {
					await request();
					throw error;
				}
			};
		},
		stop: () => controller.abort(),
	};
}

function copy(source: Element | null, target: HTMLTemplateElement) {
	if (source instanceof HTMLTemplateElement) {
		target.content.replaceChildren(target.ownerDocument.importNode(source.content, true));
	}
}
