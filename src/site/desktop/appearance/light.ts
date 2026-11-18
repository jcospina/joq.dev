import { query } from "../../dom";
import { lightConfig } from "./design-config";
import { paletteAt } from "./palette";
export function mountLight(world: HTMLElement) {
	const input = query<HTMLInputElement>("#daylight", world);
	const output = query("[data-light-label]", world);
	const abort = new AbortController();
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let value = 0,
		frame = 0;
	const paint = (v: number) => {
		value = v;
		input.value = String(v);
		for (const [key, color] of Object.entries(paletteAt(v)))
			world.style.setProperty(`--${key}`, color);
		world.style.setProperty("--light-progress", String(v / 100));
		world.dispatchEvent(new CustomEvent("illuminationchange"));

		const phase =
			v < 15
				? "Daylight"
				: v < 40
					? "Golden hour"
					: v < 62
						? "Sunset"
						: v < 85
							? "Twilight"
							: "Night";
		const label = `${phase}, ${Math.round(v)}% toward night`;
		input.setAttribute("aria-valuetext", label);
		output.textContent = label;
		world.querySelectorAll<HTMLButtonElement>("[data-light-to]").forEach((b) => {
			b.setAttribute("aria-pressed", String(Number(b.dataset.lightTo) === v));
		});
	};
	const remember = () => {
		try {
			localStorage.setItem("joq-tidepool-light", String(value));
		} catch {}
	};
	input.addEventListener(
		"input",
		() => {
			cancelAnimationFrame(frame);
			paint(Number(input.value));
		},
		{ signal: abort.signal },
	);
	input.addEventListener("change", remember, { signal: abort.signal });
	world.querySelectorAll<HTMLButtonElement>("[data-light-to]").forEach((button) => {
		button.addEventListener(
			"click",
			() => {
				cancelAnimationFrame(frame);
				const from = value,
					to = Number(button.dataset.lightTo),
					start = performance.now();
				if (reduced.matches) {
					paint(to);
					remember();
					return;
				}
				const tick = (now: number) => {
					const p = Math.min(1, (now - start) / Math.max(1, lightConfig.transitionMs));
					paint(from + (to - from) * (p * p * (3 - 2 * p)));
					if (p < 1) frame = requestAnimationFrame(tick);
					else remember();
				};
				frame = requestAnimationFrame(tick);
			},
			{ signal: abort.signal },
		);
	});
	let saved = 0;
	try {
		const v = Number(localStorage.getItem("joq-tidepool-light"));
		if (Number.isFinite(v)) saved = Math.max(0, Math.min(100, v));
	} catch {}
	paint(saved);
	return () => {
		cancelAnimationFrame(frame);
		abort.abort();
	};
}
