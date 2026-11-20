import { clampRect, type DesktopState, type DesktopWindow } from "../core/model";
import type { AppDefinition } from "../core/registry";
import { namespace, query } from "./dom";
import { paintRect } from "./geometry";
import { createTransitions } from "./transitions";
import type { DesktopOptions } from "./types";

interface PaintedWindow {
	win: DesktopWindow;
	active: boolean;
	z: number;
}

export class DesktopView {
	#initialWindowsReady: (() => void) | undefined;
	/** All initial windows have content or their loading frame in place. */
	readonly ready = new Promise<void>((resolve) => {
		this.#initialWindowsReady = resolve;
	});
	readonly nodes = new Map<string, HTMLElement>();
	readonly transitions;
	readonly #tasks = new Map<string, HTMLButtonElement>();
	readonly #cleanups = new Map<string, () => void>();
	readonly #painted = new WeakMap<HTMLElement, PaintedWindow>();

	readonly #options: DesktopOptions;
	readonly #registry: ReadonlyMap<string, AppDefinition>;
	readonly #prefix: string;

	constructor(
		options: DesktopOptions,
		registry: ReadonlyMap<string, AppDefinition>,
		prefix: string,
	) {
		this.#options = options;
		this.#registry = registry;
		this.#prefix = prefix;
		this.transitions = createTransitions(options.animateWindow);
	}

	mount(win: DesktopWindow, node: HTMLElement, app: AppDefinition) {
		this.#cleanups.get(win.id)?.();
		this.#cleanups.delete(win.id);
		const previous = this.nodes.get(win.id);
		if (previous) {
			this.transitions.finish(previous);
			previous.remove();
		}
		namespace(node, win.id, win.path, this.#prefix);
		this.nodes.set(win.id, node);
		this.#options.desktop.append(node);
		const cleanup = this.#options.mount?.(node, app);
		if (cleanup) {
			this.#cleanups.set(win.id, cleanup);
		}
	}

	render(state: DesktopState, motion: boolean) {
		const { clientWidth: width, clientHeight: height } = this.#options.desktop;
		this.#prune(new Set(state.windows.map((win) => win.id)), motion);
		state.windows.forEach((win, index) => {
			const node = this.nodes.get(win.id);
			const active = win.id === state.active;
			const previous = node && this.#painted.get(node);
			if (node) {
				this.#paintWindow(node, { win, active, z: index + 1 }, { width, height, motion });
			}
			this.#paintTask(win, node, active, previous);
		});
		if (this.#initialWindowsReady && state.windows.every((win) => this.nodes.has(win.id))) {
			this.#initialWindowsReady();
			this.#initialWindowsReady = undefined;
		}
	}

	#prune(live: ReadonlySet<string>, motion: boolean) {
		for (const [id, node] of this.nodes) {
			if (!live.has(id)) {
				this.#cleanups.get(id)?.();
				this.#cleanups.delete(id);
				this.nodes.delete(id);
				this.transitions.remove(node, motion);
			}
		}
		for (const [id, task] of this.#tasks) {
			if (!live.has(id)) {
				task.remove();
				this.#tasks.delete(id);
			}
		}
	}

	#paintWindow(
		node: HTMLElement,
		next: PaintedWindow,
		{ width, height, motion }: { width: number; height: number; motion: boolean },
	) {
		const previous = this.#painted.get(node);
		const { win, active, z } = next;
		const changedSize = previous?.win.maximized !== win.maximized;
		const from =
			motion && this.#options.animateWindow && previous && changedSize
				? node.getBoundingClientRect()
				: undefined;
		this.#updateChrome(node, next, previous);
		if (win.rect && (previous?.win.rect !== win.rect || changedSize)) {
			paintRect(node, clampRect(win.rect, width, height));
		}
		if (!previous) {
			this.transitions.show(node, motion);
		} else if (from) {
			this.transitions.resize(node, from);
		}
		this.#painted.set(node, { win, active, z });
	}

	#updateChrome(node: HTMLElement, { win, active, z }: PaintedWindow, previous?: PaintedWindow) {
		if (previous?.active !== active) {
			node.classList.toggle("active", active);
		}
		if (previous?.win.maximized !== win.maximized) {
			node.classList.toggle("maximized", win.maximized);
			query("[data-maximize]", node).setAttribute("aria-pressed", String(win.maximized));
		}
		if (previous?.z !== z) {
			node.style.zIndex = String(z);
		}
	}

	#paintTask(
		win: DesktopWindow,
		node: HTMLElement | undefined,
		active: boolean,
		previous?: PaintedWindow,
	) {
		const existing = this.#tasks.get(win.id);
		const task = existing ?? this.#createTask(win);
		if ((!existing || !previous) && !task.querySelector("[data-window-icon]")) {
			const icon = node?.querySelector("[data-window-icon]")?.cloneNode(true);
			if (icon) {
				task.prepend(icon);
			}
		}
		if (!existing || previous?.active !== active) {
			task.classList.toggle("active", active);
			task.setAttribute("aria-pressed", String(active));
		}
	}

	#createTask(win: DesktopWindow) {
		const app = this.#registry.get(win.path);
		if (!app) {
			throw new Error(`Missing application: ${win.path}`);
		}
		const document = this.#options.tasks.ownerDocument;
		const task = document.createElement("button");
		const label = document.createElement("span");
		label.textContent = app.title;
		task.append(label);
		task.dataset.task = win.id;
		task.title = app.title;
		task.setAttribute("aria-label", `${app.title}, window ${win.id.slice(7)}`);
		this.#options.tasks.append(task);
		this.#tasks.set(win.id, task);
		return task;
	}

	destroy() {
		for (const cleanup of this.#cleanups.values()) {
			cleanup();
		}
		this.#cleanups.clear();
		for (const node of this.nodes.values()) {
			node.remove();
		}
		this.nodes.clear();
		for (const task of this.#tasks.values()) {
			task.remove();
		}
		this.#tasks.clear();
	}
}
