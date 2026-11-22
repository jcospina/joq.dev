// Keep the existing light key so previously saved slider values still apply.
export const lightKey = "joq-tidepool-light";
export const wallpaperKey = "joq-wallpaper-v1";

export function readPreference(key: string): unknown {
	try {
		return JSON.parse(localStorage.getItem(key) ?? "null");
	} catch {
		return null;
	}
}

export function writePreference(key: string, value: unknown) {
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Settings still apply to this desktop when storage is unavailable.
	}
}
