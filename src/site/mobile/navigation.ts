import { mountApp } from "../../apps/mount-app";
import type { AppDefinition } from "../../apps/types";
import { createHTMLLoader } from "../../lib/desktop/browser/html-loader";
import { query } from "../dom";
import { keepLabLinks } from "../lab";
import { setWallpaperOccluded } from "../wallpaper/live";
import { currentLink } from "./current-link";
import { bindPageNavigation, type PageVisit, restoreScroll } from "./history";

function markCurrentPage(nav: HTMLElement, app: AppDefinition) {
	for (const link of nav.querySelectorAll("a")) {
		const current = currentLink(app, link.pathname);
		if (current) {
			link.setAttribute("aria-current", current);
		} else {
			link.removeAttribute("aria-current");
		}
	}
}

async function fadeContent(area: HTMLElement, entering: boolean, signal: AbortSignal) {
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
		return;
	}
	const clear = { opacity: 1, filter: "blur(0px)" };
	const frosted = { opacity: 0, filter: "blur(4px)" };
	// The glass stays in place. Only its contents dissolve and come back into focus.
	const animations = Array.from(area.querySelectorAll(".window-content > *"), (child) =>
		child.animate(entering ? [frosted, clear] : [clear, frosted], {
			duration: entering ? 230 : 110,
			easing: entering ? "ease-out" : "ease-in",
		}),
	);
	const cancel = () => {
		for (const animation of animations) {
			animation.cancel();
		}
	};
	signal.addEventListener("abort", cancel, { once: true });
	await Promise.allSettled(animations.map((animation) => animation.finished));
	signal.removeEventListener("abort", cancel);
}

export function mountMobileNavigation(
	area: HTMLElement,
	registry: ReadonlyMap<string, AppDefinition>,
	updateMetadata: (app: AppDefinition) => void,
) {
	// The bar and the phone menu both list pages; each marks the current one.
	const lists = [query(".mobile-nav"), query("#mobile-menu")];
	const load = createHTMLLoader(document);
	const wallpaper = document.querySelector<HTMLCanvasElement>("[data-default-wallpaper]");
	const initial = registry.get(area.dataset.initialPath ?? "");
	let dispose =
		initial && !initial.desktopOnly ? mountApp(query("[data-window]", area), initial) : undefined;
	async function show(url: URL, app: AppDefinition, visit: PageVisit, signal: AbortSignal) {
		const next = visit.cached ?? (await load({ path: url.pathname + url.search }, signal));
		signal.throwIfAborted();
		if (next.id !== app.id) {
			throw new Error("Unexpected mobile page");
		}
		await fadeContent(area, false, signal);
		signal.throwIfAborted();
		const scrollTop = visit.commit(query("[data-window]", area));
		dispose?.();
		// Pause the background render for a full-screen app that hides it; resume otherwise.
		if (wallpaper) {
			setWallpaperOccluded(wallpaper, Boolean(app.occludesWallpaper));
		}
		keepLabLinks(next);
		area.replaceChildren(next);
		delete area.dataset.desktopOnly;
		area.dataset.initialPath = app.path;
		dispose = mountApp(next, app);
		for (const list of lists) {
			markCurrentPage(list, app);
		}
		updateMetadata(app);
		area.focus({ preventScroll: true });
		restoreScroll(url, scrollTop);
		query("#desktop-status").textContent = document.title;
		await fadeContent(area, true, signal);
	}

	const unbind = bindPageNavigation(registry, show);
	return () => {
		unbind();
		dispose?.();
	};
}
