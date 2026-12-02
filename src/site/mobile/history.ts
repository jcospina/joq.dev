import type { AppDefinition } from "../../apps/types";

export interface PageVisit {
	cached: HTMLElement | undefined;
	commit: (leaving: HTMLElement) => number | undefined;
}

function samePage(a: URL, b: URL | Location) {
	return a.pathname === b.pathname && a.search === b.search;
}

function pageLink(event: MouseEvent) {
	if (
		event.defaultPrevented ||
		event.button !== 0 ||
		event.metaKey ||
		event.ctrlKey ||
		event.shiftKey ||
		event.altKey
	) {
		return;
	}
	const link =
		event.target instanceof Element && event.target.closest<HTMLAnchorElement>("a[href]");
	if (
		!link ||
		(link.target && link.target !== "_self") ||
		link.hasAttribute("download") ||
		link.hasAttribute("data-native")
	) {
		return;
	}
	const url = new URL(link.href);
	return url.origin === location.origin ? url : undefined;
}

export function restoreScroll(url: URL, top?: number) {
	const anchor = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
	if (top === undefined && anchor) {
		anchor.scrollIntoView();
	} else {
		window.scrollTo(0, top ?? 0);
	}
}

// Keep a few detached pages so Back restores reading controls as well as the scroll offset.
function rememberPage(pages: Map<string, HTMLElement>, key: string, node: HTMLElement) {
	pages.delete(key);
	pages.set(key, node);
	const oldest = pages.keys().next().value;
	if (pages.size > 6 && oldest !== undefined) {
		pages.delete(oldest);
	}
}

function historyKey(url: URL) {
	return JSON.stringify([history.state?.mobileEntry, url.href]);
}

// Fragment links keep their native behavior. Separate visits to the same page retain their own scroll position.
export function bindPageNavigation(
	registry: ReadonlyMap<string, AppDefinition>,
	show: (url: URL, app: AppDefinition, visit: PageVisit, signal: AbortSignal) => Promise<void>,
) {
	let pending = new AbortController();
	let rendered = new URL(location.href);
	let renderedKey = historyKey(rendered);
	const positions = new Map<string, number>();
	const pages = new Map<string, HTMLElement>();

	function visit(url: URL, push: boolean) {
		const app = registry.get(url.pathname === "/" ? "/about/" : url.pathname);
		if (!app || app.desktopOnly) {
			return false;
		}
		pending = new AbortController();
		const { signal } = pending;
		const cached = push ? undefined : pages.get(historyKey(url));
		const commit = (leaving: HTMLElement) => {
			// A page can replace its query string while the current history entry is open.
			const leavingKey = push ? historyKey(new URL(location.href)) : renderedKey;
			rememberPage(pages, leavingKey, leaving);
			if (push) {
				positions.set(leavingKey, window.scrollY);
				history.pushState({ mobileEntry: performance.now() }, "", url);
			}
			renderedKey = historyKey(url);
			rendered = url;
			return positions.get(renderedKey);
		};
		void show(url, app, { cached, commit }, signal).catch(() => {
			if (!signal.aborted) {
				location.assign(url.href);
			}
		});
		return true;
	}

	const lifetime = new AbortController();
	const options = { signal: lifetime.signal };
	window.addEventListener("pagehide", () => pending.abort(), options);
	document.addEventListener(
		"click",
		(event) => {
			const url = pageLink(event);
			if (!url) {
				return;
			}
			pending.abort();
			const atDestination = samePage(url, location);
			if (atDestination && samePage(url, rendered)) {
				if (url.href === location.href) {
					event.preventDefault();
					restoreScroll(url);
				}
				return;
			}
			if (visit(url, !atDestination)) {
				event.preventDefault();
			}
		},
		options,
	);
	window.addEventListener(
		"popstate",
		() => {
			pending.abort();
			positions.set(renderedKey, window.scrollY);
			const url = new URL(location.href);
			if (samePage(url, rendered)) {
				rendered = url;
				renderedKey = historyKey(url);
			} else if (!visit(url, false)) {
				location.reload();
			}
		},
		options,
	);
	return () => {
		lifetime.abort();
		pending.abort();
	};
}
