import { query } from "../../../site/dom";

import { bindFlyout } from "../controls/flyout";

export interface ReadingPosition {
	index: number;
	fraction: number;
}

declare global {
	interface HTMLElementEventMap {
		"reader-position": CustomEvent<ReadingPosition>;
	}
}

interface Sections {
	inset: number;
	starts: number[];
	end: number;
}

interface Scrolled {
	top: number;
	viewport: number;
	height: number;
}

// Near the end the line slides to the viewport's bottom so the last sections can finish.
function readingLine(inset: number, { top, viewport, height }: Scrolled) {
	const advance = Math.max(0, viewport * 2 - (height - top)) / Math.max(1, viewport);
	return top + inset + (viewport - inset) * Math.min(1, advance);
}

// Index -1 is the untitled opening. It fills from where the line rests at the top of the article.
export function readingPosition({ inset, starts, end }: Sections, scrolled: Scrolled) {
	const line = readingLine(inset, scrolled);
	const index = starts.findLastIndex((start) => start <= line);
	const from = starts[index] ?? readingLine(inset, { ...scrolled, top: 0 });
	const to = starts[index + 1] ?? end;
	const fraction = Math.min(1, Math.max(0, (line - from) / Math.max(1, to - from)));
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
	let page = false;
	let sections: Sections | undefined;
	let painted: ReadingPosition | undefined;
	let frame = 0;
	// Positions live in scroll space, so scrolling never measures layout. The open motion scales the
	// pane, hence the scale.
	function measure(): Sections {
		page = getComputedStyle(scroll).overflowY === "visible";
		const box = scroll.getBoundingClientRect();
		const scale = page ? 1 : box.height / scroll.offsetHeight || 1;
		const origin = page ? -scrollY : box.top - scroll.scrollTop * scale;
		const y = (edge: number) => (edge - origin) / scale;
		const scroller = page ? document.documentElement : scroll;
		const padding = parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0;
		const margin = headings[0] ? parseFloat(getComputedStyle(headings[0]).scrollMarginTop) : 0;
		return {
			// The same reading edge as a heading link, allowing for subpixel scroll rounding.
			inset: padding + margin + 1,
			starts: headings.map((heading) => y(heading.getBoundingClientRect().top)),
			end: y(body.getBoundingClientRect().bottom),
		};
	}
	function scrolled(): Scrolled {
		return page
			? { top: scrollY, viewport: innerHeight, height: document.documentElement.scrollHeight }
			: { top: scroll.scrollTop, viewport: scroll.clientHeight, height: scroll.scrollHeight };
	}
	function paint() {
		frame = 0;
		sections ??= measure();
		const position = readingPosition(sections, scrolled());
		if (position.index === painted?.index && position.fraction === painted.fraction) {
			return;
		}
		if (position.index !== painted?.index) {
			links[painted?.index ?? -1]?.removeAttribute("aria-current");
			links[position.index]?.setAttribute("aria-current", "location");
		}
		painted = position;
		scroll.dispatchEvent(new CustomEvent("reader-position", { detail: position }));
	}
	const schedule = () => {
		frame ||= requestAnimationFrame(paint);
	};
	const remeasure = () => {
		sections = undefined;
		schedule();
	};
	window.addEventListener("scroll", schedule, { passive: true, signal });
	scroll.addEventListener("scroll", schedule, { passive: true, signal });
	const resize = new ResizeObserver(remeasure);
	resize.observe(query(".article-document", scroll));
	resize.observe(scroll);
	signal.addEventListener("abort", () => {
		resize.disconnect();
		cancelAnimationFrame(frame);
		links[painted?.index ?? -1]?.removeAttribute("aria-current");
	});
	return remeasure;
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
