import { lightKey, readPreference, writePreference } from "../preferences";
import { lightConfig } from "./light-config";
import { paletteAt } from "./palette";

interface LightControl {
	/** Display the current frame of the light field. */
	paint?: (value: number) => void;
	/** Select the target immediately, including when an animation is interrupted. */
	select?: (target: number) => void;
}

/** light-reveal.css keeps the layer of this name live and above the reveal. */
const liveLayer = "light-control";

function paintPalette(world: HTMLElement, value: number) {
	for (const [key, color] of Object.entries(paletteAt(value))) {
		world.style.setProperty(`--${key}`, color);
	}
	world.style.setProperty("--light-progress", String(value / 100));
	world.dispatchEvent(new Event("illuminationchange"));
}

function bindRestore(signal: AbortSignal, restore: (value: number) => void) {
	window.addEventListener(
		"pageshow",
		(event) => {
			if (event.persisted) {
				const saved = readPreference(lightKey);
				if (typeof saved === "number") {
					restore(Math.min(100, Math.max(0, saved)));
				}
			}
		},
		{ signal },
	);
}

/** Night opens as a circle from the light origin over the day, and recedes back into it. */
function castShadow(toNight: boolean) {
	const { originOffset, boundaryOverscan, transitionMs } = lightConfig;
	const at = `at ${-originOffset}px ${-originOffset}px`;
	const radius =
		Math.hypot(innerWidth + originOffset, innerHeight + originOffset) + boundaryOverscan;
	const closed = `circle(0px ${at})`;
	const open = `circle(${radius}px ${at})`;
	document.documentElement.animate(
		// The old image paints under the new one unless raised.
		toNight ? { clipPath: [closed, open] } : { clipPath: [open, closed], zIndex: [1, 1] },
		{
			duration: transitionMs,
			easing: "ease-in-out",
			pseudoElement: `::view-transition-${toNight ? "new" : "old"}(root)`,
		},
	);
}

export function mountLight(world: HTMLElement, control: LightControl) {
	const abort = new AbortController();
	const { signal } = abort;
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let reveal: ViewTransition | undefined;
	let live: HTMLElement | undefined;
	function paint(next: number) {
		paintPalette(world, next);
		control.paint?.(next);
	}
	function hold(el: HTMLElement | undefined) {
		live?.style.removeProperty("view-transition-name");
		live = el;
		live?.style.setProperty("view-transition-name", liveLayer);
	}
	// The page turns in one frame under a snapshot, so no step of the reveal restyles or repaints it;
	// `pressed` keeps its own live layer and answers at once.
	function animate(to: number, pressed?: HTMLElement) {
		control.select?.(to);
		writePreference(lightKey, to);
		if (reduced.matches || !("startViewTransition" in document)) {
			paint(to);
			return;
		}
		hold(pressed);
		const transition = document.startViewTransition(() => paint(to));
		reveal = transition;
		transition.ready.then(
			() => castShadow(to >= 50),
			() => {},
		);
		transition.finished
			.catch(() => {})
			.then(() => {
				if (reveal === transition) {
					hold(undefined);
				}
			});
	}
	const restore = (initial: number) => {
		control.select?.(initial);
		paint(initial);
	};
	restore(Number(document.documentElement.dataset.initialLight ?? 0));
	bindRestore(signal, (saved) => {
		reveal?.skipTransition();
		restore(saved);
	});
	return {
		animate,
		set(next: number) {
			restore(next);
			writePreference(lightKey, next);
		},
		signal,
		destroy() {
			reveal?.skipTransition();
			hold(undefined);
			abort.abort();
		},
	};
}
