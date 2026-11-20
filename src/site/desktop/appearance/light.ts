import { query } from "../../dom";
import { lightKey, writePreference } from "../preferences";
import { lightConfig } from "./design-config";
import { paletteAt } from "./palette";

const phases = [
	[15, "Daylight"],
	[40, "Golden hour"],
	[62, "Sunset"],
	[85, "Twilight"],
] as const;

function renderLight(
	world: HTMLElement,
	input: HTMLInputElement,
	output: HTMLElement,
	value: number,
) {
	input.value = String(value);
	for (const [key, color] of Object.entries(paletteAt(value))) {
		world.style.setProperty(`--${key}`, color);
	}
	world.style.setProperty("--light-progress", String(value / 100));
	world.dispatchEvent(new CustomEvent("illuminationchange"));
	const phase = phases.find(([end]) => value < end)?.[1] ?? "Night";
	const label = `${phase}, ${Math.round(value)}% toward night`;
	input.setAttribute("aria-valuetext", label);
	output.textContent = label;
}

export function mountLight(world: HTMLElement) {
	const input = query<HTMLInputElement>("#daylight", world);
	const output = query("[data-light-label]", world);
	const abort = new AbortController();
	const { signal } = abort;
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let value = 0;
	let frame = 0;
	function paint(next: number) {
		value = next;
		renderLight(world, input, output, next);
	}
	function animate(to: number) {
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
	input.addEventListener(
		"input",
		() => {
			cancelAnimationFrame(frame);
			paint(Number(input.value));
			writePreference(lightKey, value);
		},
		{ signal },
	);
	for (const button of world.querySelectorAll<HTMLButtonElement>("[data-light-to]")) {
		button.addEventListener("click", () => animate(Number(button.dataset.lightTo)), { signal });
	}
	paint(Number(document.documentElement.dataset.initialLight ?? 0));
	return () => {
		cancelAnimationFrame(frame);
		abort.abort();
	};
}
