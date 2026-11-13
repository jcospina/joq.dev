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
			typeof win.minimized !== "boolean" ||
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
	if (
		state.active !== null &&
		!state.windows.some((win) => win.id === state.active && !win.minimized)
	)
		return;
	if (
		state.desktopHidden &&
		(!Array.isArray(state.desktopHidden) ||
			!state.desktopHidden.every((id) => typeof id === "string"))
	)
		return;
	return state;
}
