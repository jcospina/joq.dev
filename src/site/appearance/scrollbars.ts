/** How long a bar stays after its area stops scrolling or the pointer leaves it. */
export const scrollbarIdleMs = 800;
const fadeMs = 240;
const shown = "data-scrollbar-shown";

/**
 * Classic scrollbars rest clear (palette.css) and show a thumb while its area scrolls or its bar is
 * hovered or dragged. Overlay bars, forced colors and pages without script keep the platform's.
 */
export function mountScrollbars(signal: AbortSignal) {
	const root = document.documentElement;
	if (!classicScrollbars(document)) {
		return;
	}
	const bars = new ScrollbarActivity();
	listen(bars, signal);
	root.dataset.scrollbars = "auto";
	signal.addEventListener(
		"abort",
		() => {
			bars.stop();
			delete root.dataset.scrollbars;
		},
		{ once: true },
	);
}

/** Tracks why each scroller's bar is showing: scrolling (on a timer), hover, or a drag. */
class ScrollbarActivity {
	readonly #timers = new Map<Element, ReturnType<typeof setTimeout>>();
	readonly #fades = new Map<Element, Animation>();
	#hovered: Element | null = null;
	#pressed: Element | null = null;
	readonly #reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

	scrolled(el: Element) {
		this.#show(el);
		this.#settle(el);
	}

	hover(el: Element | null) {
		const previous = this.#hovered;
		if (el === previous) {
			return;
		}
		this.#hovered = el;
		if (previous) {
			this.#settle(previous);
		}
		if (el) {
			this.#show(el);
		}
	}

	press(el: Element) {
		this.#pressed = el;
		this.#show(el);
	}

	release() {
		const el = this.#pressed;
		this.#pressed = null;
		if (el) {
			this.#settle(el);
		}
	}

	stop() {
		for (const timer of this.#timers.values()) {
			clearTimeout(timer);
		}
		for (const fade of this.#fades.values()) {
			fade.cancel();
		}
		for (const el of document.querySelectorAll(`[${shown}]`)) {
			el.removeAttribute(shown);
		}
	}

	#show(el: Element) {
		clearTimeout(this.#timers.get(el));
		this.#timers.delete(el);
		this.#fades.get(el)?.cancel();
		this.#fades.delete(el);
		el.setAttribute(shown, "");
	}

	#settle(el: Element) {
		if (el === this.#hovered || el === this.#pressed) {
			return;
		}
		clearTimeout(this.#timers.get(el));
		this.#timers.set(
			el,
			setTimeout(() => this.#hide(el), scrollbarIdleMs),
		);
	}

	#hide(el: Element) {
		this.#timers.delete(el);
		const color = legacyColors(getComputedStyle(el).scrollbarColor);
		el.removeAttribute(shown);
		if (this.#reducedMotion.matches || !el.isConnected) {
			return;
		}
		// Overlay bars fade out. The open end keyframe eases to the clear resting colour.
		const fade = el.animate([{ scrollbarColor: color, offset: 0 }], {
			duration: fadeMs,
			easing: "ease-out",
		});
		this.#fades.set(el, fade);
		fade.onfinish = () => this.#fades.delete(el);
	}
}

function listen(bars: ScrollbarActivity, signal: AbortSignal) {
	const options = { capture: true, passive: true, signal };
	document.addEventListener(
		"scroll",
		(event) => {
			// Only a real scroll shows a bar, not a scroll event some script dispatched.
			const el = event.target === document ? document.documentElement : event.target;
			if (event.isTrusted && el instanceof Element) {
				bars.scrolled(el);
			}
		},
		options,
	);
	document.addEventListener(
		"pointermove",
		(event) => {
			if (event.pointerType === "mouse" && event.buttons === 0) {
				// A drag that ended on a bar may not deliver pointerup to the page.
				bars.release();
				bars.hover(barAt(event));
			}
		},
		options,
	);
	document.addEventListener(
		"pointerdown",
		(event) => {
			const el = event.pointerType === "mouse" ? barAt(event) : null;
			if (el) {
				bars.press(el);
			}
		},
		options,
	);
	for (const type of ["pointerup", "pointercancel"] as const) {
		window.addEventListener(type, () => bars.release(), options);
	}
	document.addEventListener(
		"pointerout",
		(event) => {
			// The viewport bar sits on the window edge, so the pointer often leaves straight from it.
			if (!event.relatedTarget) {
				bars.hover(null);
			}
		},
		options,
	);
}

/** The scroller whose bar is under a mouse pointer. Events over a bar target its scroller. */
function barAt(event: PointerEvent) {
	const el = event.target;
	const root = document.documentElement;
	if (el === root) {
		const outside = event.clientX >= root.clientWidth || event.clientY >= root.clientHeight;
		return outside ? root : null;
	}
	return el instanceof Element && el !== document.body && overflows(el) && outsideClient(el, event)
		? el
		: null;
}

function overflows(el: Element) {
	return (
		el.clientHeight > 0 && (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth)
	);
}

/** Past the padding box but inside the border box: on a scrollbar, its corner, or a border. */
function outsideClient(el: Element, event: PointerEvent) {
	const rect = el.getBoundingClientRect();
	const x = event.clientX - rect.left - el.clientLeft;
	const y = event.clientY - rect.top - el.clientTop;
	return x < 0 || y < 0 || x >= el.clientWidth || y >= el.clientHeight;
}

/**
 * The thumb computes to `color(srgb …)` (it is a color-mix). Chromium interpolates that against
 * transparent through black, so the fade starts from the same colour in legacy rgba().
 */
export function legacyColors(value: string) {
	return value.replace(
		/color\(srgb ([\d.e-]+ [\d.e-]+ [\d.e-]+)(?: \/ ([\d.e-]+))?\)/g,
		(_, channels: string, alpha = "1") =>
			`rgba(${channels
				.split(" ")
				.map((channel) => Math.round(Number(channel) * 255))
				.join(", ")}, ${alpha})`,
	);
}

/** Whether scrollbars take layout space here, rather than overlaying content. */
function classicScrollbars(doc: Document) {
	const probe = doc.createElement("div");
	probe.style.cssText =
		"position:fixed;top:0;left:0;width:64px;height:64px;overflow:scroll;visibility:hidden;pointer-events:none";
	doc.body.append(probe);
	const width = probe.offsetWidth - probe.clientWidth;
	probe.remove();
	return width > 0;
}
