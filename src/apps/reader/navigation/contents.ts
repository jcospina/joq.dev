import { query } from "../../../site/dom";

import { bindFlyout } from "../controls/flyout";

export interface ReadingPosition {
	index: number;
	fraction: number;
}

function readingPosition(
	scroll: HTMLElement,
	body: HTMLElement,
	headings: HTMLElement[],
): ReadingPosition {
	const page = getComputedStyle(scroll).overflowY === "visible";
	const viewport = page ? innerHeight : scroll.clientHeight;
	const origin = page ? 0 : scroll.getBoundingClientRect().top;
	const bottom = page
		? document.documentElement.scrollHeight - window.scrollY
		: scroll.scrollHeight - scroll.scrollTop;
	const advance = Math.max(0, viewport * 2 - bottom) / Math.max(1, viewport);
	const scroller = page ? document.documentElement : scroll;
	const padding = parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0;
	const margin = headings[0] ? parseFloat(getComputedStyle(headings[0]).scrollMarginTop) : 0;
	// Use the same reading edge as a heading link, allowing for subpixel scroll rounding.
	const inset = padding + margin + 1;
	const line = origin + inset + (viewport - inset) * Math.min(1, advance);
	const index = headings.findLastIndex((heading) => heading.getBoundingClientRect().top <= line);
	const start = (headings[index] ?? body).getBoundingClientRect().top;
	const end =
		headings[index + 1]?.getBoundingClientRect().top ?? body.getBoundingClientRect().bottom;
	const fraction = Math.min(1, Math.max(0, (line - start) / Math.max(1, end - start)));
	return { index, fraction };
}

function trackSection(
	nav: HTMLElement,
	scroll: HTMLElement,
	body: HTMLElement,
	signal: AbortSignal,
) {
	const links = [...nav.querySelectorAll<HTMLAnchorElement>("a")];
	for (const link of links) {
		link.dataset.litScheme = "";
	}
	const headings = [...body.querySelectorAll<HTMLElement>(":is(h2,h3)[id]")];
	for (const heading of headings) {
		heading.tabIndex = -1;
	}
	let frame = 0;
	function paint() {
		frame = 0;
		const position = readingPosition(scroll, body, headings);
		for (const [index, link] of links.entries()) {
			if (index === position.index) {
				link.setAttribute("aria-current", "location");
			} else {
				link.removeAttribute("aria-current");
			}
		}
		if (scroll.hasAttribute("data-measure-sections")) {
			scroll.dispatchEvent(new CustomEvent("reader-position", { detail: position }));
		}
	}
	const schedule = () => {
		if (!frame) {
			frame = requestAnimationFrame(paint);
		}
	};
	window.addEventListener("scroll", schedule, { passive: true, signal });
	scroll.addEventListener("scroll", schedule, { passive: true, signal });
	const resize = new ResizeObserver(schedule);
	resize.observe(body);
	resize.observe(scroll);
	signal.addEventListener("abort", () => {
		resize.disconnect();
		cancelAnimationFrame(frame);
	});
	return schedule;
}

export function bindContents(reader: HTMLElement, signal: AbortSignal) {
	const nav = reader.querySelector<HTMLElement>(".article-outline");
	if (!nav) {
		return;
	}
	const button = query("[data-contents]", reader);
	const scroll = query(".article-scroll", reader);
	const body = query(".article-body", reader);
	const track = trackSection(nav, scroll, body, signal);
	nav.id ||= `${reader.id}-contents`;
	nav.dataset.litSurface = "";
	nav.dataset.litScheme = "";
	button.setAttribute("aria-controls", nav.id);
	bindFlyout(button, nav, signal);
	const close = () => {
		if (nav.matches(":popover-open")) {
			nav.hidePopover();
		}
	};
	nav.addEventListener("click", close, { signal });
	signal.addEventListener("abort", () => {
		nav.popover = null;
	});
	return (compact: boolean) => {
		nav.popover = compact ? "auto" : null;
		track();
	};
}
