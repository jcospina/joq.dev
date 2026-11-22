import { mobileViewport } from "../../site/viewport";

function placeActions(actions: HTMLElement, host: HTMLElement) {
	if (actions.parentElement === host) {
		return;
	}
	const focused = document.activeElement;
	host.prepend(actions);
	if (focused instanceof HTMLElement && actions.contains(focused)) {
		focused.focus({ preventScroll: true });
	}
}

function followArticle(node: HTMLElement, actions: HTMLElement, header: HTMLElement) {
	const cover = node.querySelector<HTMLElement>(".opening-kicker");
	const scroll = node.querySelector<HTMLElement>(".article-scroll");
	const outline = node.querySelector<HTMLElement>(".article-outline");
	const label = outline?.querySelector<HTMLElement>(":scope > span");
	if (!scroll || !cover) {
		return;
	}
	const sync = () => {
		const pinned =
			outline &&
			label &&
			node.dataset.spread === "wide" &&
			outline.getBoundingClientRect().top <=
				scroll.getBoundingClientRect().top + parseFloat(getComputedStyle(outline).top) + 1;
		placeActions(actions, pinned && label ? label : cover);
	};
	const headerFocused = document.activeElement === header;
	placeActions(actions, cover);
	sync();
	if (headerFocused) {
		actions.querySelector<HTMLElement>("[data-maximize]")?.focus({ preventScroll: true });
	}
	const resize = new ResizeObserver(sync);
	resize.observe(scroll);
	resize.observe(cover);
	scroll.addEventListener("scroll", sync, { passive: true });
	return () => {
		resize.disconnect();
		scroll.removeEventListener("scroll", sync);
		placeActions(actions, header);
	};
}

export function bindReaderWindowActions(node: HTMLElement, signal: AbortSignal) {
	const mobile = matchMedia(mobileViewport);
	const header = node.querySelector<HTMLElement>(":scope > [data-drag]");
	const actions = header?.querySelector<HTMLElement>(".window-actions");
	const zoom = actions?.querySelector<HTMLElement>("[data-maximize]");
	if (!header || !actions || !zoom) {
		return;
	}
	let maximized = false;
	let stopFollowing: (() => void) | undefined;
	const sync = () => {
		const next = node.matches(".maximized:not([inert])") && !mobile.matches;
		if (next === maximized) {
			return;
		}
		maximized = next;
		stopFollowing?.();
		stopFollowing = maximized ? followArticle(node, actions, header) : undefined;
		const label = `${maximized ? "Restore" : "Maximize"} ${node.dataset.title}`;
		zoom.setAttribute("aria-label", label);
		zoom.title = label;
	};
	document.addEventListener(
		"keydown",
		(event) => {
			if (
				event.key === "Escape" &&
				!event.defaultPrevented &&
				maximized &&
				node.matches(".active") &&
				!document.querySelector(":popover-open")
			) {
				zoom.click();
			}
		},
		{ signal },
	);
	const observer = new MutationObserver(sync);
	observer.observe(node, { attributes: true, attributeFilter: ["class", "inert"] });
	mobile.addEventListener("change", sync, { signal });
	signal.addEventListener("abort", () => {
		observer.disconnect();
		stopFollowing?.();
	});
	sync();
}
