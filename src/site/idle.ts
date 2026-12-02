/**
 * Runs `run` once the page has finished loading and the browser is idle, so work that the first
 * view does not need (fragments fetched for later) never competes with it. Abort cancels it.
 */
export function afterLoadIdle(run: () => void, signal: AbortSignal) {
	const idle = () => {
		if (signal.aborted) {
			return;
		}
		if ("requestIdleCallback" in window) {
			const handle = requestIdleCallback(run, { timeout: 2000 });
			signal.addEventListener("abort", () => cancelIdleCallback(handle), { once: true });
		} else {
			const handle = setTimeout(run, 200);
			signal.addEventListener("abort", () => clearTimeout(handle), { once: true });
		}
	};
	if (document.readyState === "complete") {
		idle();
	} else {
		window.addEventListener("load", idle, { once: true, signal });
	}
}

/** Parses an HTML fragment fetched from /fragments/ into nodes of `document`. */
export async function fetchFragment(path: string, document: Document, signal: AbortSignal) {
	const response = await fetch(path, { signal });
	if (!response.ok) {
		throw new Error(`Fragment unavailable: ${path}`);
	}
	return document.createRange().createContextualFragment(await response.text());
}
