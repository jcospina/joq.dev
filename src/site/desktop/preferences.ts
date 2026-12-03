import { type DesktopState, type Rect, readRect, readSnapshot, reduce } from "../../lib/desktop";

import { isRecord } from "../objects";
import { readPreference, writePreference } from "../preferences";

export const layoutKey = "joq-desktop-windows-v2";
export const fullScreenParam = "full";

function savedPositions(saved: unknown, hasPath: (path: string) => boolean) {
	const positions = new Map<string, Rect>();
	if (isRecord(saved) && isRecord(saved.positions)) {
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
				if (win.custom && win.rect) {
					positions.set(win.path, win.rect);
				}
			}
			writePreference(key, { ...state, positions: Object.fromEntries(positions) });
		},
	};
}
