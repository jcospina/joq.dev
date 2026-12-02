/** How a desktop that owns the page URL reads its state from history and writes it back. */
import { readSnapshot } from "../core/history";
import { type DesktopState, reduce } from "../core/model";
import { isRecord } from "../core/objects";
import type { Desktop } from "./desktop";

function historyRecord(value: unknown): { desktop?: unknown } {
	return isRecord(value) ? value : {};
}

export function historyData(api: Desktop) {
	return { ...historyRecord(api.window.history.state), desktop: api.state };
}

// The maximized parameter only adds full screen: without it, a visitor's saved layout stands.
export function stateFromHistory(api: Desktop, value: unknown, fallback: () => DesktopState) {
	const saved = readSnapshot(historyRecord(value).desktop, (path) => api.registry.has(path));
	const state = saved ?? fallback();
	const win = state.windows.find((item) => item.id === state.active);
	const param = api.options.maximizedParam;
	const asked = param && new URLSearchParams(api.window.location.search).get(param) === "true";
	return asked && win && !win.maximized ? reduce(state, { type: "maximize", id: win.id }) : state;
}

/** The address for the current state: `path` when the active window changed, else this page's. */
export function historyUrl(api: Desktop, path?: string) {
	const { href } = api.window.location;
	const url = new URL(path ? `${path}${api.options.historySearch ?? ""}` : href, href);
	const param = api.options.maximizedParam;
	const maximized = api.active()?.maximized === true;
	if (param && (url.searchParams.get(param) === "true") !== maximized) {
		if (maximized) {
			url.searchParams.set(param, "true");
		} else {
			url.searchParams.delete(param);
		}
	}
	return url.href;
}
