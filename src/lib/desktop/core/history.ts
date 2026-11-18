import type { DesktopState, DesktopWindow } from "./model";
/** History is untrusted (old deployments and browser extensions can write it). */
export function readSnapshot(
	value: unknown,
	hasPath: (path: string) => boolean,
): DesktopState | undefined {
	if (!value || typeof value !== "object") return;
	const state = value as DesktopState;
	if (!Array.isArray(state.windows) || !Number.isSafeInteger(state.sequence) || state.sequence < 0)
		return;
	const ids = new Set<string>();
	const paths = new Set<string>();
	for (const win of state.windows as DesktopWindow[]) {
		if (
			!win ||
			typeof win.id !== "string" ||
			!/^window-[1-9]\d*$/.test(win.id) ||
			ids.has(win.id) ||
			paths.has(win.path) ||
			Number(win.id.slice(7)) > state.sequence ||
			!hasPath(win.path) ||
			typeof win.maximized !== "boolean"
		)
			return;
		if (
			win.rect &&
			!["x", "y", "width", "height"].every((key) =>
				Number.isFinite(win.rect![key as keyof typeof win.rect]),
			)
		)
			return;
		ids.add(win.id);
		paths.add(win.path);
	}
	if (state.active !== null && !ids.has(state.active)) return;
	// Copy current fields so older entries restore all their windows as open.
	const windows = state.windows.map(({ id, path, maximized, rect }) => ({
		id,
		path,
		maximized,
		rect,
	}));
	const activeIndex = windows.findIndex((win) => win.id === state.active);
	if (activeIndex >= 0 && activeIndex < windows.length - 1)
		windows.push(...windows.splice(activeIndex, 1));
	return {
		windows,
		active: state.active ?? state.windows.at(-1)?.id ?? null,
		sequence: state.sequence,
	};
}
