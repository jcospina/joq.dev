import { mountLight } from "../appearance/light";
import { day, night } from "../appearance/palette-colors";
import { query } from "../dom";

export function mountThemeToggle(world: HTMLElement) {
	const button = query<HTMLButtonElement>(".mobile-theme", world);
	const themeColor = query<HTMLMetaElement>('meta[name="theme-color"]');
	const light = mountLight(world, {
		select(target) {
			const dark = target >= 50;
			button.setAttribute("aria-pressed", String(dark));
			themeColor.content = dark ? night.ground : day.ground;
		},
	});
	button.addEventListener(
		"click",
		() => light.animate(button.getAttribute("aria-pressed") === "true" ? 0 : 100),
		{ signal: light.signal },
	);
	button.hidden = false;
	return light.destroy;
}
