/** DOM-free window manager. Array order is the bounded stacking order, back to front. */
export interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}
export interface DesktopWindow {
	id: string;
	path: string;
	minimized: boolean;
	maximized: boolean;
	rect?: Rect;
}
export interface DesktopState {
	windows: DesktopWindow[];
	active: string | null;
	sequence: number;
	desktopHidden?: string[];
}
export type Action =
	| { type: "open"; path: string }
	| { type: "focus" | "close" | "minimize" | "maximize"; id: string }
	| { type: "geometry"; id: string; rect: Rect }
	| { type: "show-desktop" };
export const emptyState = (): DesktopState => ({ windows: [], active: null, sequence: 0 });
export function reduce(state: DesktopState, action: Action): DesktopState {
	let windows = state.windows;
	let sequence = state.sequence;
	let active = state.active;
	if (action.type === "open") {
		const existing = windows.find((w) => w.path === action.path);
		if (existing) return reduce(state, { type: "focus", id: existing.id });
		const win: DesktopWindow = {
			id: `window-${++sequence}`,
			path: action.path,
			minimized: false,
			maximized: false,
		};
		return { windows: [...windows, win], active: win.id, sequence };
	}
	if (action.type === "show-desktop") {
		const visible = windows.filter((w) => !w.minimized);
		if (visible.length)
			return {
				...state,
				windows: windows.map((w) => ({ ...w, minimized: true })),
				active: null,
				desktopHidden: visible.map((w) => w.id),
			};
		const restore = new Set(state.desktopHidden ?? []);
		windows = windows.map((w) => (restore.has(w.id) ? { ...w, minimized: false } : w));
		return { windows, active: windows.findLast((w) => !w.minimized)?.id ?? null, sequence };
	}
	const win = windows.find((w) => w.id === action.id);
	if (!win) return state;
	switch (action.type) {
		case "focus":
			if (active === win.id && !win.minimized) return state;
			windows = [...windows.filter((w) => w !== win), { ...win, minimized: false }];
			active = win.id;
			break;
		case "close":
			windows = windows.filter((w) => w !== win);
			break;
		case "minimize":
			windows = windows.map((w) => (w === win ? { ...w, minimized: true } : w));
			break;
		case "maximize":
			windows = windows.map((w) => (w === win ? { ...w, maximized: !w.maximized } : w));
			break;
		case "geometry":
			windows = windows.map((w) => (w === win ? { ...w, rect: action.rect } : w));
			break;
	}
	if (!windows.some((w) => w.id === active && !w.minimized))
		active = windows.findLast((w) => !w.minimized)?.id ?? null;
	return { ...state, windows, active, sequence };
}
export function clampRect(rect: Rect, width: number, height: number): Rect {
	const w = Math.max(1, Math.min(width, Math.max(290, rect.width)));
	const h = Math.max(1, Math.min(height, Math.max(230, rect.height)));
	return {
		x: Math.max(0, Math.min(width - w, rect.x)),
		y: Math.max(0, Math.min(height - h, rect.y)),
		width: w,
		height: h,
	};
}
