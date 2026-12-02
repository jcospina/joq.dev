import { Lenses } from "./lens";
import { opaque, phone, surfaces } from "./surface";

/**
 * What the light controller writes on a moving surface. The rim lights itself from geometry, so
 * these declarations never change what it draws.
 */
const relit = /(?:^|;)\s*(?:--lit-[a-z-]+|color-scheme)\s*:[^;]*/g;

function unlit(style: string | null) {
	return (style ?? "").replace(relit, "");
}

/**
 * Mutations that matter to the rim: not its own layers or colour probe, not a style or class
 * rewritten to the value it already had, and not a surface relit as it moves.
 */
function matters(record: MutationRecord) {
	const target = record.target;
	if (!(target instanceof Element) || target.closest(".glass-lens, [data-glass-probe]")) {
		return false;
	}
	if (record.type === "childList") {
		return true;
	}
	const value = target.getAttribute(record.attributeName ?? "");
	return record.attributeName === "style"
		? unlit(record.oldValue) !== unlit(value)
		: record.oldValue !== value;
}

/** Watches an element's own style and class, keeping old values to drop no-op rewrites. */
function watch(observer: MutationObserver, el: Element) {
	observer.observe(el, {
		attributes: true,
		attributeOldValue: true,
		attributeFilter: ["style", "class"],
	});
}

/** New windows and panels get watched as they arrive. */
function watchAdded(observer: MutationObserver, records: MutationRecord[]) {
	for (const record of records) {
		for (const node of record.addedNodes) {
			if (node instanceof HTMLElement && node.matches(surfaces)) {
				watch(observer, node);
			}
		}
	}
}

/** Starts the rim when the page is idle, so it never delays the desktop becoming usable. */
export function mountGlassRim(world: HTMLElement) {
	let stop: (() => void) | undefined;
	const start = () => {
		stop = mount(world);
	};
	// Safari has no requestIdleCallback; a short timeout lets the first frames paint first.
	let cancel: () => void;
	if ("requestIdleCallback" in window) {
		const id = requestIdleCallback(start, { timeout: 500 });
		cancel = () => cancelIdleCallback(id);
	} else {
		const id = setTimeout(start, 50);
		cancel = () => clearTimeout(id);
	}
	return () => {
		cancel();
		stop?.();
	};
}

function mount(world: HTMLElement) {
	const lifetime = new AbortController();
	const { signal } = lifetime;
	const lenses = new Lenses(world);
	// Layout may have changed: measure again before drawing.
	const move = () => {
		lenses.moved = true;
		lenses.draw();
	};
	// illuminationchange fires on slider input and each sun/moon frame, and another listener writes
	// --night-radius, so draw in a microtask after it: still before paint, and reading no layout.
	let relightQueued = false;
	const relight = () => {
		if (relightQueued) {
			return;
		}
		relightQueued = true;
		queueMicrotask(() => {
			relightQueued = false;
			if (!signal.aborted) {
				lenses.draw();
			}
		});
	};
	world.addEventListener("illuminationchange", relight, { signal });
	// Windows move, stack and resize through inline styles. Only the desktop root, its children and
	// each window are watched: the light controller restyles dozens of elements inside them per step.
	const desktop = new MutationObserver((records) => {
		const changes = records.filter(matters);
		watchAdded(desktop, changes);
		if (changes.length === 0) {
			return;
		}
		lenses.moved = true;
		lenses.draw(changes.some((r) => r.type === "childList" || r.attributeName === "class"));
	});
	// One registration for the desktop root: observing a node again replaces its options. Its
	// style only ever carries the light, which illuminationchange already redraws.
	desktop.observe(world, {
		childList: true,
		attributes: true,
		attributeOldValue: true,
		attributeFilter: ["class"],
	});
	const area = world.querySelector("#desktop");
	if (area) {
		desktop.observe(area, { childList: true });
	}
	for (const el of world.querySelectorAll(surfaces)) {
		watch(desktop, el);
	}
	// The theme root holds the light tokens painted before the light controller started.
	const root = new MutationObserver(relight);
	root.observe(document.documentElement, { attributeFilter: ["style"] });
	const art = new MutationObserver(() => lenses.refresh());
	if (lenses.wallpaper) {
		art.observe(lenses.wallpaper, { attributes: true, attributeFilter: ["width", "height"] });
	}
	// The lab review panel opens and closes without a style change.
	const sizes = new ResizeObserver(move);
	for (const el of world.querySelectorAll(surfaces)) {
		sizes.observe(el);
	}
	addEventListener("resize", move, { signal });
	phone.addEventListener("change", move, { signal });
	opaque.addEventListener("change", move, { signal });
	lenses.refresh();
	lenses.warm();
	return () => {
		lifetime.abort();
		for (const observer of [desktop, root, art]) {
			observer.disconnect();
		}
		sizes.disconnect();
		lenses.destroy();
	};
}
