import { defaultPalette, palettes } from "../../../apps/wallpaper/palettes";
import { readPreference, wallpaperKey, writePreference } from "../preferences";
import { drawToFit } from "./draw";
import { defaults, knobs, type Settings } from "./settings";

export interface Wallpaper {
	settings: Settings;
	inks: typeof defaultPalette;
}
export const originalWallpaper: Wallpaper = { settings: defaults, inks: defaultPalette };
const compositions = new WeakMap<HTMLCanvasElement, Wallpaper>();
export function readWallpaper(canvas: HTMLCanvasElement) {
	return compositions.get(canvas) ?? originalWallpaper;
}
export function setWallpaper(canvas: HTMLCanvasElement, art: Wallpaper) {
	compositions.set(canvas, art);
	writePreference(wallpaperKey, { settings: art.settings, palette: art.inks.name });
	canvas.dispatchEvent(new Event("wallpaperchange"));
}
function savedWallpaper(): Wallpaper {
	const saved = readPreference(wallpaperKey);
	if (!saved || typeof saved !== "object" || !("settings" in saved) || !("palette" in saved)) {
		return originalWallpaper;
	}
	const values = saved.settings;
	if (!values || typeof values !== "object") {
		return originalWallpaper;
	}
	return {
		settings: readSettings(values),
		inks: palettes.find((inks) => inks.name === saved.palette) ?? defaultPalette,
	};
}

function readSettings(values: object): Settings {
	const settings = { ...defaults };
	for (const { key, min, max } of knobs) {
		const value: unknown = Reflect.get(values, key);
		if (typeof value === "number" && Number.isFinite(value)) {
			settings[key] = Math.max(min, Math.min(max, Math.round(value)));
		}
	}
	if ("seed" in values && typeof values.seed === "number" && Number.isInteger(values.seed)) {
		settings.seed = values.seed >>> 0;
	}
	return settings;
}
export function mountWallpaper(canvas: HTMLCanvasElement) {
	let frame = 0;
	function paint() {
		frame = 0;
		const { settings, inks } = readWallpaper(canvas);
		drawToFit(canvas, settings, inks);
	}
	function schedule() {
		if (!frame) {
			frame = requestAnimationFrame(paint);
		}
	}
	compositions.set(canvas, savedWallpaper());
	paint();
	const observer = new ResizeObserver(schedule);
	observer.observe(canvas);
	canvas.addEventListener("wallpaperchange", schedule);
	return () => {
		observer.disconnect();
		cancelAnimationFrame(frame);
		canvas.removeEventListener("wallpaperchange", schedule);
	};
}
