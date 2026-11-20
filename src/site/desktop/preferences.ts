import { type DesktopState, type Rect, readRect, readSnapshot, reduce } from "../../lib/desktop";

// Keep the existing light key so previously saved slider values still apply.
export const lightKey = "joq-tidepool-light";
export const wallpaperKey = "joq-wallpaper-v1";
export const layoutKey = (workspace: boolean) =>
	workspace ? "joq-lab-windows-v1" : "joq-desktop-windows-v1";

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

function savedPositions(saved: unknown, hasPath: (path: string) => boolean) {
	const positions = new Map<string, Rect>();
	if (
		saved &&
		typeof saved === "object" &&
		"positions" in saved &&
		saved.positions &&
		typeof saved.positions === "object"
	) {
		for (const [path, value] of Object.entries(saved.positions)) {
			const rect = readRect(value);
			if (rect && hasPath(path)) {
				positions.set(path, rect);
			}
		}
	}
	return positions;
}

export function windowPreferences(
	key: string,
	hasPath: (path: string) => boolean,
	requestedPath?: string,
) {
	const saved = readPreference(key);
	const snapshot = readSnapshot(saved, hasPath);
	const positions = savedPositions(saved, hasPath);
	const initialState =
		snapshot && requestedPath ? reduce(snapshot, { type: "open", path: requestedPath }) : snapshot;
	return {
		...(initialState && { initialState }),
		preferredRect: (path: string) => positions.get(path),
		onStateChange(state: DesktopState) {
			for (const win of state.windows) {
				if (win.rect) {
					positions.set(win.path, win.rect);
				}
			}
			writePreference(key, { ...state, positions: Object.fromEntries(positions) });
		},
	};
}
