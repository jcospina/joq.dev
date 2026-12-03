import { type Action, clampRect, type DesktopWindow, emptyState, reduce } from "../core/model";
import { createRegistry } from "../core/registry";
import { bindInputs } from "./desktop-input";
import { DesktopView } from "./desktop-view";
import { query } from "./dom";
import { rect } from "./geometry";
import { historyData, historyUrl, stateFromHistory } from "./page-history";
import type { DesktopHandle, DesktopOptions } from "./types";
import { cloneWindow, failedWindow } from "./window-content";

let instanceSequence = 0;

// A new page lets each app place the windows the visitor never moved or resized.
function placedByApp({ rect: bounds, custom, ...win }: DesktopWindow): DesktopWindow {
	return custom && bounds ? { ...win, rect: bounds, custom } : win;
}

export class Desktop {
	readonly window;
	readonly registry;
	readonly #prefix = `desktop-${++instanceSequence}`;
	readonly lifetime = new AbortController();
	readonly view: DesktopView;
	readonly gestures = new Set<() => void>();
	readonly useHistory: boolean;
	state;
	#lastReportedState: DesktopOptions["initialState"];
	readonly #pending = new Map<string, AbortController>();
	#destroyed = false;
	#navigation = 0;
	#resizeFrame = 0;
	#metadataPath: string | undefined;

	constructor(readonly options: DesktopOptions) {
		const window = options.desktop.ownerDocument.defaultView;
		if (!window) {
			throw new Error("The desktop document has no window");
		}
		this.window = window;
		this.registry = createRegistry(options.apps);
		this.view = new DesktopView(options, this.registry, this.#prefix);
		this.useHistory = options.history === true;
		const fallback = () => options.initialState ?? this.#stateForPath(options.initialPath);
		const state = this.useHistory
			? stateFromHistory(this, window.history.state, fallback)
			: fallback();
		this.state = { ...state, windows: state.windows.map(placedByApp) };
	}

	start(initial: HTMLElement | null | undefined) {
		const win = this.state.windows.find((item) => item.path === this.options.initialPath);
		if (win && initial) {
			this.view.mount(win, initial, this.#app(win));
		} else {
			initial?.remove();
		}
		bindInputs(this);
		if (win && initial && !win.rect) {
			this.#setGeometry(win.id, initial);
		}
		this.#render();
		this.#save();
		this.followHash();
		void this.#loadWindows();
	}

	#app(win: DesktopWindow) {
		const app = this.registry.get(win.path);
		if (!app) {
			throw new Error(`Missing application: ${win.path}`);
		}
		return app;
	}

	#stateForPath(path: string | undefined) {
		const state = emptyState();
		return path && this.registry.has(path) ? reduce(state, { type: "open", path }) : state;
	}

	#loadWindows() {
		return Promise.all(this.state.windows.map((win) => this.#load(win)));
	}

	active() {
		return this.state.windows.find((win) => win.id === this.state.active);
	}

	focusActive() {
		const node = this.state.active ? this.view.nodes.get(this.state.active) : undefined;
		const { focusFallback, toggle, desktop } = this.options;
		const target = node ? query("[data-drag]", node) : (focusFallback ?? toggle ?? desktop);
		target.focus({ preventScroll: true });
		// A host skin may hide the title bar of a maximized window; its maximize control then
		// keeps keyboard focus on the window the user just brought forward.
		if (node && this.window.document.activeElement !== target) {
			node.querySelector<HTMLElement>("[data-maximize]")?.focus({ preventScroll: true });
		}
	}

	#metadata() {
		const win = this.active();
		const app = win && this.registry.get(win.path);
		const path = app?.path ?? "/";
		if (this.#metadataPath !== path) {
			this.#metadataPath = path;
			this.options.onActiveChange?.(app);
		}
	}

	#save(push = false, preserveUrl = false) {
		const { history } = this.window;
		if (this.useHistory && push) {
			const path = preserveUrl ? undefined : (this.active()?.path ?? "/");
			history.pushState(historyData(this), "", historyUrl(this, path));
		} else if (this.useHistory) {
			history.replaceState(historyData(this), "", historyUrl(this));
		}
		this.#metadata();
	}

	#render(motion = false) {
		this.view.render(this.state, motion);
		if (this.#lastReportedState !== this.state) {
			this.#lastReportedState = this.state;
			this.options.onStateChange?.(this.state);
		}
		for (const [id, controller] of this.#pending) {
			if (!this.state.windows.some((win) => win.id === id)) {
				controller.abort();
				this.#pending.delete(id);
			}
		}
	}

	dispatch(action: Action, push = true, focus = false) {
		if (this.#destroyed || (action.type === "open" && !this.registry.has(action.path))) {
			return;
		}
		const next = reduce(this.state, action);
		if (next === this.state) {
			return;
		}
		const sameActive = next.active === this.state.active;
		this.state = next;
		this.#render(true);
		this.#save(push, sameActive);
		if (focus) {
			this.focusActive();
		}
	}

	#setGeometry(id: string, node: HTMLElement, offset = 0) {
		const current = this.state.windows.find((win) => win.id === id);
		if (!current || current.rect) {
			return;
		}
		const preferred = this.options.preferredRect?.(current.path);
		const { clientWidth, clientHeight } = this.options.desktop;
		this.state = reduce(this.state, {
			type: "geometry",
			id,
			rect: clampRect(preferred ?? rect(node, offset), clientWidth, clientHeight),
			custom: preferred !== undefined,
		});
	}

	async #load(win: DesktopWindow, motion = false) {
		if (this.#destroyed || this.view.nodes.has(win.id) || this.#pending.has(win.id)) {
			return;
		}
		const controller = new AbortController();
		this.#pending.set(win.id, controller);
		const app = this.#app(win);
		this.options.status.textContent = `Opening ${app.title}`;
		const timer = setTimeout(() => this.#showPlaceholder(win, controller.signal, motion), 150);
		const cancel = () => clearTimeout(timer);
		controller.signal.addEventListener("abort", cancel, { once: true });
		try {
			const node = await this.options.load(app, controller.signal);
			cancel();
			if (!controller.signal.aborted && this.#hasWindow(win.id)) {
				this.#showLoaded(win, node, motion);
			}
		} catch {
			if (!controller.signal.aborted) {
				this.#showFailure(win, motion);
			}
		} finally {
			controller.signal.removeEventListener("abort", cancel);
			cancel();
			if (this.#pending.get(win.id) === controller) {
				this.#pending.delete(win.id);
			}
		}
	}

	#hasWindow(id: string) {
		return this.state.windows.some((win) => win.id === id);
	}

	#present(win: DesktopWindow, node: HTMLElement, motion: boolean) {
		const opening = motion && !this.view.nodes.has(win.id);
		this.view.mount(win, node, this.#app(win));
		// Preserve geometry chosen while the app was being loaded.
		const offset = (this.state.windows.findIndex((item) => item.id === win.id) % 8) * 18;
		this.#setGeometry(win.id, node, offset);
		this.#render(opening);
	}

	#showPlaceholder(win: DesktopWindow, signal: AbortSignal, motion: boolean) {
		if (signal.aborted || !this.#hasWindow(win.id)) {
			return;
		}
		const app = this.#app(win);
		const node = cloneWindow(this.options.windowTemplate, app);
		if (node) {
			// The window keeps the rect measured here, so the frame must match the loaded one.
			node.classList.add(...(this.options.frame?.(app)?.match(/\S+/g) ?? []));
			this.#present(win, node, motion);
			if (this.state.active === win.id) {
				this.focusActive();
			}
		}
	}

	#showLoaded(win: DesktopWindow, node: HTMLElement, motion: boolean) {
		this.#present(win, node, motion);
		this.#save();
		if (this.state.active === win.id) {
			this.focusActive();
			this.followHash();
		}
		this.options.status.textContent = `${this.#app(win).title} opened`;
	}

	#showFailure(win: DesktopWindow, motion: boolean) {
		const app = this.#app(win);
		const retry = () => {
			this.view.nodes.get(win.id)?.remove();
			this.view.nodes.delete(win.id);
			void this.#load(win);
		};
		const node = failedWindow(this.window.document, app, retry, this.options.errorTemplate);
		this.#present(win, node, motion);
		this.focusActive();
		this.options.status.textContent = `Could not open ${app.title}`;
	}

	open(path: string) {
		if (this.#destroyed || !this.registry.has(path)) {
			return;
		}
		this.closeLauncher();
		this.dispatch({ type: "open", path });
		const win = this.active();
		if (win && this.view.nodes.has(win.id)) {
			this.focusActive();
		} else if (win) {
			void this.#load(win, true);
		}
	}

	closeLauncher(restore = false) {
		const { launcher, toggle } = this.options;
		if (!launcher || !toggle) {
			return;
		}
		if (!launcher.hidden) {
			launcher.hidden = true;
			toggle.setAttribute("aria-expanded", "false");
		}
		if (restore) {
			toggle.focus();
		}
	}

	followHash() {
		const { hash } = this.window.location;
		const id = this.state.active;
		if (!this.useHistory || !hash || !id) {
			return;
		}
		let fragment: string;
		try {
			fragment = decodeURIComponent(hash.slice(1));
		} catch {
			return;
		}
		const node = this.view.nodes.get(id);
		const target =
			node &&
			Array.from(node.querySelectorAll<HTMLElement>("[id]")).find(
				(el) => el.id === `${this.#prefix}-${id}-${fragment}` || el.id === fragment,
			);
		if (target) {
			if (target.tabIndex < 0) {
				target.tabIndex = -1;
			}
			target.scrollIntoView({ block: "start" });
			target.focus({ preventScroll: true });
		}
	}

	async restore(value: unknown) {
		if (!this.useHistory) {
			return;
		}
		const ticket = ++this.#navigation;
		this.view.transitions.finishAll();
		for (const [id, controller] of this.#pending) {
			controller.abort();
			this.view.nodes.get(id)?.remove();
			this.view.nodes.delete(id);
		}
		this.#pending.clear();
		const fallback = () => this.#stateForPath(this.window.location.pathname);
		this.state = stateFromHistory(this, value, fallback);
		this.#render();
		await this.#loadWindows();
		if (!this.#destroyed && ticket === this.#navigation) {
			this.#metadata();
			this.focusActive();
			this.followHash();
		}
	}

	resize() {
		cancelAnimationFrame(this.#resizeFrame);
		this.#resizeFrame = requestAnimationFrame(() => {
			const { clientWidth, clientHeight } = this.options.desktop;
			for (const win of this.state.windows) {
				const node = this.view.nodes.get(win.id);
				if (node && !win.maximized) {
					this.state = reduce(this.state, {
						type: "geometry",
						id: win.id,
						rect: clampRect(win.rect ?? rect(node), clientWidth, clientHeight),
					});
				}
			}
			this.#render();
			this.#save();
		});
	}

	destroy() {
		if (this.#destroyed) {
			return;
		}
		this.#destroyed = true;
		this.#navigation++;
		this.lifetime.abort();
		this.view.transitions.finishAll();
		cancelAnimationFrame(this.#resizeFrame);
		for (const end of this.gestures) {
			end();
		}
		for (const controller of this.#pending.values()) {
			controller.abort();
		}
		this.#pending.clear();
		this.view.destroy();
	}
}

export function createDesktop({ initialWindow, ...options }: DesktopOptions): DesktopHandle {
	const desktop = new Desktop(options);
	desktop.start(initialWindow);
	return {
		open: (path: string) => desktop.open(path),
		dispatch(action: Action) {
			if (action.type === "open") {
				desktop.open(action.path);
			} else {
				desktop.dispatch(action);
			}
		},
		ready: desktop.view.ready,
		getState: () => structuredClone(desktop.state),
		destroy: () => desktop.destroy(),
	};
}
