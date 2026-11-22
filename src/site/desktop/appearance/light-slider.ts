import { mountLight } from "../../appearance/light";
import { query } from "../../dom";

const phases = [
	[15, "Daylight"],
	[40, "Golden hour"],
	[62, "Sunset"],
	[85, "Twilight"],
] as const;

export function mountLightSlider(world: HTMLElement) {
	const input = query<HTMLInputElement>("#daylight", world);
	const output = query("[data-light-label]", world);
	const light = mountLight(world, {
		paint(value) {
			input.value = String(value);
			const phase = phases.find(([end]) => value < end)?.[1] ?? "Night";
			const label = `${phase}, ${Math.round(value)}% toward night`;
			input.setAttribute("aria-valuetext", label);
			output.textContent = label;
		},
	});
	const { signal } = light;
	input.addEventListener("input", () => light.set(Number(input.value)), { signal });
	for (const button of world.querySelectorAll<HTMLButtonElement>("[data-light-to]")) {
		button.addEventListener("click", () => light.animate(Number(button.dataset.lightTo)), {
			signal,
		});
	}
	return light.destroy;
}
