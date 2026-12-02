import { isRecord } from "../objects";
import { readPreference, wallpaperKey, writePreference } from "../preferences";
import { drawToFit } from "./draw";
import { defaultPalette, type Palette, palettes } from "./palettes";
import { defaults, knobs, type Settings } from "./settings";

export interface Wallpaper {
	settings: Settings;
	inks: Palette;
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
	if (!(isRecord(saved) && "palette" in saved && isRecord(saved.settings))) {
		return originalWallpaper;
	}
	return {
		settings: readSettings(saved.settings),
		inks: palettes.find((inks) => inks.name === saved.palette) ?? defaultPalette,
	};
}

function readSettings(values: Record<string, unknown>): Settings {
	const settings = { ...defaults };
	for (const { key, min, max } of knobs) {
		const value = values[key];
		if (typeof value === "number" && Number.isFinite(value)) {
			settings[key] = Math.max(min, Math.min(max, Math.round(value)));
		}
	}
	if (typeof values.seed === "number" && Number.isInteger(values.seed)) {
		settings.seed = values.seed >>> 0;
	}
	return settings;
}
/** While this attribute is set, mountWallpaper skips painting the canvas — it is occluded. */
const occludedAttribute = "data-wallpaper-occluded";

/**
 * Pauses the shared background while a full-screen mobile app covers it, so drawToFit never runs
 * unseen. The composition stays current (setWallpaper), so resuming repaints the latest state once.
 */
export function setWallpaperOccluded(canvas: HTMLCanvasElement, occluded: boolean) {
	if (occluded) {
		canvas.setAttribute(occludedAttribute, "");
	} else if (canvas.hasAttribute(occludedAttribute)) {
		canvas.removeAttribute(occludedAttribute);
		canvas.dispatchEvent(new Event("wallpaperchange"));
	}
}

export function mountWallpaper(canvas: HTMLCanvasElement) {
	let frame = 0;
	function paint() {
		frame = 0;
		if (canvas.hasAttribute(occludedAttribute)) {
			return;
		}
		const { settings, inks } = readWallpaper(canvas);
		drawToFit(canvas, settings, inks);
	}
	function schedule() {
		if (!frame && !canvas.hasAttribute(occludedAttribute)) {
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
