import { query } from "../../dom";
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
	for (const button of world.querySelectorAll<HTMLButtonElement>("[data-light-to]")) {
		button.setAttribute("aria-pressed", String(Number(button.dataset.lightTo) === value));
	}
}

function savedLight() {
	try {
		const value = Number(localStorage.getItem("joq-tidepool-light"));
		if (Number.isFinite(value)) {
			return Math.max(0, Math.min(100, value));
		}
	} catch {}
	return 0;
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
	function remember() {
		try {
			localStorage.setItem("joq-tidepool-light", String(value));
		} catch {}
	}
	function animate(to: number) {
		cancelAnimationFrame(frame);
		if (reduced.matches) {
			paint(to);
			remember();
			return;
		}
		const from = value;
		const start = performance.now();
		function tick(now: number) {
			const p = Math.min(1, (now - start) / Math.max(1, lightConfig.transitionMs));
			paint(from + (to - from) * (p * p * (3 - 2 * p)));
			if (p < 1) {
				frame = requestAnimationFrame(tick);
			} else {
				remember();
			}
		}
		frame = requestAnimationFrame(tick);
	}
	input.addEventListener(
		"input",
		() => {
			cancelAnimationFrame(frame);
			paint(Number(input.value));
		},
		{ signal },
	);
	input.addEventListener("change", remember, { signal });
	for (const button of world.querySelectorAll<HTMLButtonElement>("[data-light-to]")) {
		button.addEventListener("click", () => animate(Number(button.dataset.lightTo)), { signal });
	}
	paint(savedLight());
	return () => {
		cancelAnimationFrame(frame);
		abort.abort();
	};
}
