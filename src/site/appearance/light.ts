import { lightKey, readPreference, writePreference } from "../preferences";
import { lightConfig } from "./design-config";
import { paletteAt } from "./palette";

interface LightControl {
	/** Display the current frame of the light field. */
	paint?: (value: number) => void;
	/** Select the target immediately, including when an animation is interrupted. */
	select?: (target: number) => void;
}

function paintPalette(world: HTMLElement, value: number) {
	for (const [key, color] of Object.entries(paletteAt(value))) {
		world.style.setProperty(`--${key}`, color);
	}
	world.style.setProperty("--light-progress", String(value / 100));
	world.dispatchEvent(new CustomEvent("illuminationchange"));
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

export function mountLight(world: HTMLElement, control: LightControl) {
	const abort = new AbortController();
	const { signal } = abort;
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let value = 0;
	let frame = 0;
	function paint(next: number) {
		value = next;
		paintPalette(world, next);
		control.paint?.(next);
	}
	function animate(to: number) {
		control.select?.(to);
		cancelAnimationFrame(frame);
		writePreference(lightKey, to);
		if (reduced.matches) {
			paint(to);
			return;
		}
		const from = value;
		const start = performance.now();
		function tick(now: number) {
			const p = Math.min(1, (now - start) / Math.max(1, lightConfig.transitionMs));
			paint(from + (to - from) * (p * p * (3 - 2 * p)));
			if (p < 1) {
				frame = requestAnimationFrame(tick);
			}
		}
		frame = requestAnimationFrame(tick);
	}
	const restore = (initial: number) => {
		control.select?.(initial);
		paint(initial);
	};
	restore(Number(document.documentElement.dataset.initialLight ?? 0));
	bindRestore(signal, (saved) => {
		cancelAnimationFrame(frame);
		restore(saved);
	});
	return {
		animate,
		set(next: number) {
			cancelAnimationFrame(frame);
			restore(next);
			writePreference(lightKey, next);
		},
		signal,
		destroy() {
			cancelAnimationFrame(frame);
			abort.abort();
		},
	};
}
