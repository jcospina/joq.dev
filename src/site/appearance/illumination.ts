import { lightConfig } from "./design-config";
// Native text and controls remain the single source of truth. Each material and
// glyph samples one shared radial light field in viewport coordinates.
export function mountIllumination(world: HTMLElement, viewport: HTMLElement = world) {
	const abort = new AbortController();
	let queued = false,
		frame = 0,
		alive = true,
		animateUntil = 0;
	const observedSurfaces = new Set<Element>();
	world.style.setProperty("--light-origin", `${-lightConfig.originOffset}px`);
	const geometry = () => {
		cancelAnimationFrame(frame);
		frame = 0;
		if (!alive) {
			return;
		}
		paintGeometry(world, viewport);
		if (performance.now() < animateUntil) {
			frame = requestAnimationFrame(geometry);
		}
	};
	const schedule = () => {
		if (!frame) {
			frame = requestAnimationFrame(geometry);
		}
	};
	const observer = new MutationObserver(() => {
		if (!queued) {
			queued = true;
			queueMicrotask(() => {
				queued = false;
				if (alive) {
					wrap();
				}
			});
		}
	});
	const wrap = () => {
		observer.disconnect();
		wrapText(world);
		observeSurfaces(world, resize, observedSurfaces);
		observer.observe(world, { subtree: true, childList: true, characterData: true });
		schedule();
	};
	const resize = new ResizeObserver(schedule);
	resize.observe(viewport);
	if (viewport !== world) {
		window.addEventListener("scroll", schedule, { signal: abort.signal, passive: true });
	}
	bindGeometryEvents(world, abort.signal, schedule, geometry);
	const trackMotion = (duration: number) => {
		animateUntil = Math.max(animateUntil, performance.now() + duration);
		schedule();
	};
	world.addEventListener("transitionrun", (event) => trackMotion(transitionDuration(event)), {
		signal: abort.signal,
	});
	world.addEventListener(
		"windowmotion",
		(event) => trackMotion((event as CustomEvent<number>).detail),
		{ signal: abort.signal },
	);
	window.addEventListener("resize", schedule, { signal: abort.signal });
	animateUntil = performance.now() + 800;
	wrap();
	geometry();
	return () => {
		alive = false;
		observer.disconnect();
		resize.disconnect();
		observedSurfaces.clear();
		abort.abort();
		cancelAnimationFrame(frame);
	};
}

function transitionDuration(event: TransitionEvent) {
	if (!(event.target instanceof Element)) {
		return 0;
	}
	const transition = event.target
		.getAnimations()
		.find(
			(animation) =>
				animation instanceof CSSTransition && animation.transitionProperty === event.propertyName,
		);
	const endTime = transition?.effect?.getComputedTiming().endTime;
	return typeof endTime === "number" ? endTime : 0;
}

function wrapText(world: HTMLElement) {
	// A paragraph paints one gradient behind its glyphs, including inline links,
	// emphasis and code. Its text keeps the browser's native line breaking.
	for (const paragraph of world.querySelectorAll<HTMLElement>(
		"[data-lit-prose] p:not([data-lit-ink])",
	)) {
		paragraph.dataset.litInk = "";
	}
	const walker = document.createTreeWalker(world, NodeFilter.SHOW_TEXT),
		nodes: Text[] = [];
	while (walker.nextNode()) {
		const node = walker.currentNode as Text;
		if (
			!node.textContent?.trim() ||
			node.parentElement?.closest("[data-lit-ink],svg,textarea,select,script,style,output,.sr-only")
		) {
			continue;
		}
		nodes.push(node);
	}
	for (const text of nodes) {
		// Keep collapsible whitespace in the surrounding line. Inside an inline-block
		// the browser would discard it at either edge of the painted text.
		const start = text.data.search(/[^ \t\r\n\f]/);
		const node = start > 0 ? text.splitText(start) : text;
		const end = node.data.search(/[ \t\r\n\f]+$/);
		if (end > 0) {
			node.splitText(end);
		}
		const span = document.createElement("span");
		span.dataset.litInk = "";
		node.replaceWith(span);
		span.append(node);
	}
}

function bindGeometryEvents(
	world: HTMLElement,
	signal: AbortSignal,
	schedule: () => void,
	geometry: () => void,
) {
	world.addEventListener("illuminationchange", geometry, { signal });
	world.addEventListener("pointermove", schedule, { signal });
	world.addEventListener("keydown", schedule, { signal });
	world.addEventListener("click", schedule, { signal });
	world.addEventListener("scroll", schedule, { signal, capture: true });
}

function observeSurfaces(
	world: HTMLElement,
	resize: ResizeObserver,
	observedSurfaces: Set<Element>,
) {
	for (const surface of observedSurfaces) {
		if (!world.contains(surface)) {
			resize.unobserve(surface);
			observedSurfaces.delete(surface);
		}
	}
	for (const surface of world.querySelectorAll(".window,.window-content,[data-drag]")) {
		if (!observedSurfaces.has(surface)) {
			resize.observe(surface);
			observedSurfaces.add(surface);
		}
	}
}

function paintGeometry(world: HTMLElement, viewport: HTMLElement) {
	const targets =
		"[data-lit-ink],[data-lit-surface],[data-lit-scheme],.app-glyph,.window,.window-content,.world-bar,.tide-dock,.action,.dock-app";
	const area = viewport.getBoundingClientRect();
	const x = area.left - lightConfig.originOffset,
		y = area.top - lightConfig.originOffset;
	const t = Number(world.style.getPropertyValue("--light-progress")) || 0;
	const radius =
		t *
		(Math.hypot(area.width + lightConfig.originOffset, area.height + lightConfig.originOffset) +
			lightConfig.boundaryOverscan);
	const data = [...world.querySelectorAll<HTMLElement>(targets)].map(
		(el) => [el, el.getBoundingClientRect()] as const,
	);
	// One physical pixel of coverage smoothing, independent of display density.
	world.style.setProperty("--light-edge", `${0.5 / (window.devicePixelRatio || 1)}px`);
	world.style.setProperty("--night-radius", `${radius}px`);
	for (const [el, r] of data) {
		el.style.setProperty("--lit-x", `${x - r.left}px`);
		el.style.setProperty("--lit-y", `${y - r.top}px`);
		// Native control chrome needs a single scheme. Sample its center in the same light field.
		if (el.hasAttribute("data-lit-scheme")) {
			const distance = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
			const night = distance <= radius;
			el.style.colorScheme = night ? "dark" : "light";
			el.style.setProperty("--lit-night", String(Number(night)));
		}
	}
}
