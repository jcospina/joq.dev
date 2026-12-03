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

interface Reveal {
	transition: ViewTransition;
	/** The light in the still snapshot. */
	from: number;
	/** The light painted under the circle, live. */
	into: number;
	/** Where the last press sent the light: `into`, or back to `from`. */
	target: number;
	/** Whether the circle runs back towards `from`. */
	turned: boolean;
	clip?: Animation;
}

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
	return document.documentElement.animate(
		{ clipPath: toNight ? [closed, open] : [open, closed] },
		{
			duration: transitionMs,
			easing: "ease-in-out",
			// Holds either end until the reveal is gone; light.ts cancels it then.
			fill: "both",
			pseudoElement: `::view-transition-${toNight ? "new" : "old"}(root)`,
		},
	);
}

function steer(current: Reveal) {
	const back = current.target !== current.into;
	if (current.clip && back !== current.turned) {
		current.clip.reverse();
		current.turned = back;
	}
}

/** A press mid-reveal turns the circle around: a new snapshot would catch the page already turned. */
function turnAround(current: Reveal | undefined, to: number) {
	if (!current || current.clip?.playState === "finished") {
		return false;
	}
	current.target = to;
	steer(current);
	return true;
}

/** The page turns to `into` under a snapshot of `from`, then the circle shows it. */
function openReveal(from: number, into: number, paint: (value: number) => void): Reveal {
	document.documentElement.dataset.lightReveal = into >= 50 ? "cast" : "recede";
	const current: Reveal = {
		transition: document.startViewTransition(() => paint(into)),
		from,
		into,
		target: into,
		turned: false,
	};
	current.transition.ready.then(
		() => {
			current.clip = castShadow(into >= 50);
			steer(current);
			// The reveal still covers the page here, so turning it back shows no frame of `into`.
			current.clip.finished.then(
				() => current.target !== current.into && paint(current.target),
				() => {},
			);
		},
		() => {},
	);
	return current;
}

function closeReveal(current: Reveal | undefined) {
	current?.clip?.cancel();
	current?.transition.skipTransition();
	delete document.documentElement.dataset.lightReveal;
}

// Mid-reveal, Chromium and WebKit hit the root and Gecko misses a named control, so a press over the
// control that lands on an ancestor of it still counts.
function bindMissedPress(
	signal: AbortSignal,
	control: () => HTMLElement | undefined,
	press: () => void,
) {
	document.addEventListener(
		"pointerdown",
		(event) => {
			const el = control();
			if (!el || event.button !== 0 || !(event.target instanceof Node)) {
				return;
			}
			const box = el.getBoundingClientRect();
			const over =
				event.clientX >= box.left &&
				event.clientX <= box.right &&
				event.clientY >= box.top &&
				event.clientY <= box.bottom;
			if (over && event.target.contains(el)) {
				press();
			}
		},
		{ signal },
	);
}

export function mountLight(world: HTMLElement, control: LightControl) {
	const abort = new AbortController();
	const { signal } = abort;
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let shown = 0;
	let reveal: Reveal | undefined;
	let live: HTMLElement | undefined;
	function paint(next: number) {
		shown = next;
		paintPalette(world, next);
		control.paint?.(next);
	}
	function hold(el: HTMLElement | undefined) {
		live?.style.removeProperty("view-transition-name");
		live = el;
		live?.style.setProperty("view-transition-name", liveLayer);
	}
	function stop() {
		closeReveal(reveal);
		reveal = undefined;
		hold(undefined);
	}
	// The page turns in one frame under a snapshot, so no step of the reveal restyles or repaints it;
	// `pressed` keeps its own live layer and answers at once.
	function animate(to: number, pressed?: HTMLElement) {
		control.select?.(to);
		writePreference(lightKey, to);
		if (turnAround(reveal, to)) {
			return;
		}
		stop();
		if (reduced.matches || !("startViewTransition" in document)) {
			paint(to);
			return;
		}
		hold(pressed);
		const current = openReveal(shown, to, (value) => reveal === current && paint(value));
		reveal = current;
		current.transition.finished
			.catch(() => {})
			.then(() => {
				if (reveal === current) {
					stop();
					if (shown !== current.target) {
						paint(current.target);
					}
				}
			});
	}
	bindMissedPress(
		signal,
		() => (reveal ? live : undefined),
		() => reveal && animate(reveal.target === reveal.into ? reveal.from : reveal.into, live),
	);
	const restore = (initial: number) => {
		control.select?.(initial);
		paint(initial);
	};
	restore(Number(document.documentElement.dataset.initialLight ?? 0));
	bindRestore(signal, (saved) => {
		stop();
		restore(saved);
	});
	return {
		animate,
		set(next: number) {
			stop();
			restore(next);
			writePreference(lightKey, next);
		},
		signal,
		destroy() {
			stop();
			abort.abort();
		},
	};
}
