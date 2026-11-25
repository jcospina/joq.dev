import { Lenses } from "./lens";
import { opaque, phone, surfaces } from "./surface";

/**
 * Mutations that matter to the rim: not its own layers or colour probe, and not a style or class
 * rewritten to the value it already had.
 */
function matters(record: MutationRecord) {
	const target = record.target;
	if (!(target instanceof Element) || target.closest(".glass-lens, [data-glass-probe]")) {
		return false;
	}
	return (
		record.type === "childList" ||
		record.oldValue !== target.getAttribute(record.attributeName ?? "")
	);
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
	// The light slider restyles the desktop and theme root on input, and the light controller
	// relights every surface in the next frame. Drawing after it costs one style pass, not two.
	const later = () => lenses.retry();
	// Windows move, stack and resize through their own inline styles; redraw before the frame
	// paints. Only the desktop root, its children and each window are watched: the light
	// controller relights dozens of elements inside them on every step of the slider.
	const desktop = new MutationObserver((records) => {
		const changes = records.filter(matters);
		watchAdded(desktop, changes);
		if (changes.length === 0) {
			return;
		}
		if (changes.every((record) => record.target === world)) {
			later();
			return;
		}
		lenses.moved = true;
		lenses.draw(changes.some((r) => r.type === "childList" || r.attributeName === "class"));
	});
	watch(desktop, world);
	desktop.observe(world, { childList: true });
	const area = world.querySelector("#desktop");
	if (area) {
		desktop.observe(area, { childList: true });
	}
	for (const el of world.querySelectorAll(surfaces)) {
		watch(desktop, el);
	}
	const root = new MutationObserver(later);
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
	const warm = "requestIdleCallback" in window ? requestIdleCallback : setTimeout;
	warm(() => {
		if (!signal.aborted) {
			lenses.warm();
		}
	});
	return () => {
		lifetime.abort();
		for (const observer of [desktop, root, art]) {
			observer.disconnect();
		}
		sizes.disconnect();
		lenses.destroy();
	};
}
