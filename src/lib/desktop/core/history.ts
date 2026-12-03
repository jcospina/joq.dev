import type { DesktopState, DesktopWindow, Rect } from "./model";
import { isRecord } from "./objects";

export function readRect(value: unknown): Rect | undefined {
	if (!isRecord(value)) {
		return;
	}
	const { x, y, width, height } = value;
	if (
		typeof x !== "number" ||
		typeof y !== "number" ||
		typeof width !== "number" ||
		typeof height !== "number"
	) {
		return;
	}
	if ([x, y, width, height].every(Number.isFinite)) {
		return { x, y, width, height };
	}
	return undefined;
}

function readWindow(
	value: unknown,
	sequence: number,
	hasPath: (path: string) => boolean,
): DesktopWindow | undefined {
	if (!isRecord(value)) {
		return;
	}
	const { id, path, maximized } = value;
	if (typeof id !== "string" || !/^window-[1-9]\d*$/.test(id) || Number(id.slice(7)) > sequence) {
		return;
	}
	if (typeof path !== "string" || !hasPath(path) || typeof maximized !== "boolean") {
		return;
	}
	const rect = readRect(value.rect);
	if (value.rect != null && !rect) {
		return;
	}
	if (!rect) {
		return { id, path, maximized };
	}
	return value.custom === true
		? { id, path, maximized, rect, custom: true }
		: { id, path, maximized, rect };
}

function readWindows(entries: unknown[], sequence: number, hasPath: (path: string) => boolean) {
	const windows: DesktopWindow[] = [];
	const ids = new Set<string>();
	const paths = new Set<string>();
	for (const entry of entries) {
		const win = readWindow(entry, sequence, hasPath);
		if (!win || ids.has(win.id) || paths.has(win.path)) {
			return;
		}
		ids.add(win.id);
		paths.add(win.path);
		windows.push(win);
	}
	return windows;
}

/** History is untrusted (old deployments and browser extensions can write it). */
export function readSnapshot(
	value: unknown,
	hasPath: (path: string) => boolean,
): DesktopState | undefined {
	if (!isRecord(value)) {
		return;
	}
	const { active, sequence, windows: entries } = value;
	if (
		typeof sequence !== "number" ||
		!Number.isSafeInteger(sequence) ||
		sequence < 0 ||
		!Array.isArray(entries)
	) {
		return;
	}
	const windows = readWindows(entries, sequence, hasPath);
	if (!windows) {
		return;
	}
	const activeIndex = windows.findIndex((win) => win.id === active);
	if (active !== null && activeIndex < 0) {
		return;
	}
	if (activeIndex >= 0 && activeIndex < windows.length - 1) {
		windows.push(...windows.splice(activeIndex, 1));
	}
	return { windows, active: windows.at(-1)?.id ?? null, sequence };
}
