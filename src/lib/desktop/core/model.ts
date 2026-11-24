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
	maximized: boolean;
	rect?: Rect;
}
export interface DesktopState {
	windows: DesktopWindow[];
	active: string | null;
	sequence: number;
}
export type Action =
	| { type: "open"; path: string }
	| { type: "focus" | "close" | "maximize"; id: string }
	| { type: "geometry"; id: string; rect: Rect };
export const emptyState = (): DesktopState => ({ windows: [], active: null, sequence: 0 });
export function reduce(state: DesktopState, action: Action): DesktopState {
	let windows = state.windows;
	let sequence = state.sequence;
	let active = state.active;
	if (action.type === "open") {
		const existing = windows.find((w) => w.path === action.path);
		if (existing) {
			return reduce(state, { type: "focus", id: existing.id });
		}
		const win: DesktopWindow = { id: `window-${++sequence}`, path: action.path, maximized: false };
		return { windows: [...windows, win], active: win.id, sequence };
	}
	const win = windows.find((w) => w.id === action.id);
	if (!win) {
		return state;
	}
	switch (action.type) {
		case "focus":
			if (active === win.id) {
				return state;
			}
			windows = [...windows.filter((w) => w !== win), win];
			active = win.id;
			break;
		case "close":
			windows = windows.filter((w) => w !== win);
			if (active === win.id) {
				active = windows.at(-1)?.id ?? null;
			}
			break;
		case "maximize":
			windows = windows.map((w) => (w === win ? { ...w, maximized: !w.maximized } : w));
			break;
		case "geometry":
			windows = windows.map((w) => (w === win ? { ...w, rect: action.rect } : w));
			break;
	}
	return { ...state, windows, active, sequence };
}
export const minimumWindowSize = { width: 290, height: 230 } as const;

export function clampRect(rect: Rect, width: number, height: number): Rect {
	const w = Math.max(1, Math.min(width, Math.max(minimumWindowSize.width, rect.width)));
	const h = Math.max(1, Math.min(height, Math.max(minimumWindowSize.height, rect.height)));
	return {
		x: Math.max(0, Math.min(width - w, rect.x)),
		y: Math.max(0, Math.min(height - h, rect.y)),
		width: w,
		height: h,
	};
}

/** Move only the dragged edges, stopping at the minimum size or the desktop boundary. */
export function resizeRect(
	start: Rect,
	edge: string,
	[dx, dy]: readonly [number, number],
	{ width, height }: Pick<Rect, "width" | "height">,
): Rect {
	const bounds = clampRect(start, width, height);
	let { x, y } = bounds;
	let right = x + bounds.width;
	let bottom = y + bounds.height;
	if (edge.includes("w")) {
		x = Math.max(0, Math.min(right - minimumWindowSize.width, x + dx));
	} else if (edge.includes("e")) {
		right = Math.min(width, Math.max(x + minimumWindowSize.width, right + dx));
	}
	if (edge.includes("n")) {
		y = Math.max(0, Math.min(bottom - minimumWindowSize.height, y + dy));
	} else if (edge.includes("s")) {
		bottom = Math.min(height, Math.max(y + minimumWindowSize.height, bottom + dy));
	}
	return { x, y, width: right - x, height: bottom - y };
}
