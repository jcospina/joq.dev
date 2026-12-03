import { query } from "../dom";
import { mountLight } from "./light";
import { day, night } from "./palette-colors";

/** A native switch turns on release; this one turns as a mouse or pen presses, so it moves at once. */
function turnOnPress(toggle: HTMLInputElement, turn: () => void, signal: AbortSignal) {
	const row: HTMLElement = toggle.closest("label") ?? toggle;
	let pressed = false;
	// Touch keeps the native tap, so a scroll that starts on the switch cannot turn it.
	row.addEventListener(
		"pointerdown",
		(event) => {
			pressed = event.pointerType !== "touch" && event.button === 0 && !toggle.disabled;
			if (pressed) {
				toggle.checked = !toggle.checked;
				toggle.focus({ preventScroll: true, focusVisible: false });
				turn();
			}
		},
		{ signal },
	);
	// The click that ends the press would turn it back. Keyboard clicks (detail 0) still turn it.
	row.addEventListener(
		"click",
		(event) => {
			if (pressed && event.detail > 0) {
				event.preventDefault();
			}
			pressed = false;
		},
		{ signal },
	);
}

/**
 * Dark mode: the desktop bar's switch, the phone menu's switch and the mobile bar's button (above
 * 480px) all show the same state and animate the same light between full day and full night.
 */
export function mountThemeToggle(world: HTMLElement) {
	const button = world.querySelector<HTMLButtonElement>(".mobile-theme");
	const toggles = [...world.querySelectorAll<HTMLInputElement>("[data-theme-switch]")];
	const themeColor = query<HTMLMetaElement>('meta[name="theme-color"]');
	const light = mountLight(world, {
		select(target) {
			const dark = target >= 50;
			button?.setAttribute("aria-pressed", String(dark));
			for (const toggle of toggles) {
				toggle.checked = dark;
			}
			themeColor.content = dark ? night.ground : day.ground;
		},
	});
	button?.addEventListener(
		"click",
		() => light.animate(button.getAttribute("aria-pressed") === "true" ? 0 : 100, button),
		{ signal: light.signal },
	);
	for (const toggle of toggles) {
		// The dial, not the glass track: a layer of its own would lose the frost behind it.
		const dial =
			toggle.parentElement?.querySelector<HTMLElement>(":scope > .theme-dial") ?? undefined;
		const turn = () => light.animate(toggle.checked ? 100 : 0, dial);
		toggle.addEventListener("change", turn, { signal: light.signal });
		turnOnPress(toggle, turn, light.signal);
	}
	return light.destroy;
}
