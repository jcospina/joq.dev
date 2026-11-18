import { readSnapshot } from "../core/history";
import { type Action, clampRect, type DesktopWindow, emptyState, reduce } from "../core/model";
import { createRegistry } from "../core/registry";
import { namespace } from "./dom";
import { paintRect, rect } from "./geometry";
import { startGesture } from "./gestures";
import { createTransitions } from "./transitions";
import type { DesktopOptions } from "./types";

let instanceSequence = 0;

export function createDesktop({ initialWindow: initial = null, ...options }: DesktopOptions) {
	const { root, desktop, tasks, launcher, toggle, status } = options;
	const domPrefix = `desktop-${++instanceSequence}`;
	const document = desktop.ownerDocument;
	const window = document.defaultView!;
	const { history, location } = window;
	const query = <T extends HTMLElement = HTMLElement>(selector: string, scope: ParentNode = root) =>
		scope.querySelector<T>(selector)!;
	function onRoot<K extends keyof HTMLElementEventMap>(
		type: K,
		listener: (event: HTMLElementEventMap[K]) => void,
	) {
		root.addEventListener(type, listener as EventListener, { signal: lifetime.signal });
	}
	function onWindow<K extends keyof WindowEventMap>(
		type: K,
		listener: (event: WindowEventMap[K]) => void,
	) {
		window.addEventListener(type, listener as EventListener, { signal: lifetime.signal });
	}
	const registry = createRegistry(options.apps);
	const lifetime = new AbortController();
	const gestureCleanups = new Set<() => void>();
	let destroyed = false;
	const useHistory = options.history === true;
	const transitions = createTransitions(options.animateWindow);
	const nodes = new Map<string, HTMLElement>();
	const taskNodes = new Map<string, HTMLButtonElement>();
	const pending = new Map<string, AbortController>();
	const cleanups = new Map<string, () => void>();
	const restored = readSnapshot(useHistory ? history.state?.desktop : undefined, (path) =>
		registry.has(path),
	);
	let state = restored ?? emptyState();
	let navigation = 0;
	const initialPath = options.initialPath;
	if (!restored && initialPath && registry.has(initialPath))
		state = reduce(state, { type: "open", path: initialPath });
	const painted = new WeakMap<HTMLElement, { win: DesktopWindow; active: boolean; z: number }>();
	let metadataPath: string | undefined;

	function mount(win: DesktopWindow, node: HTMLElement) {
		cleanups.get(win.id)?.();
		cleanups.delete(win.id);
		const previous = nodes.get(win.id);
		if (previous) {
			transitions.finish(previous);
			previous.remove();
		}
		namespace(node, win.id, win.path, domPrefix);
		nodes.set(win.id, node);
		desktop.append(node);
		const cleanup = options.mount?.(node, registry.get(win.path)!);
		if (cleanup) cleanups.set(win.id, cleanup);
	}
	const initialWindow =
		state.windows.find((w) => w.id === state.active && w.path === initialPath) ??
		state.windows.find((w) => w.path === initialPath);
	if (initialWindow && initial) mount(initialWindow, initial);
	else initial?.remove();
	function focusActive() {
		const node = state.active && nodes.get(state.active);
		(node ? query("[data-drag]", node) : toggle).focus({ preventScroll: true });
	}
	function metadata() {
		const win = state.windows.find((w) => w.id === state.active);
		const app = win && registry.get(win.path);
		if (metadataPath === (app?.path ?? "/")) return;
		metadataPath = app?.path ?? "/";
		options.onActiveChange?.(app || undefined);
	}
	function save(push = false) {
		const win = state.windows.find((w) => w.id === state.active);
		const path = win?.path ?? "/";
		if (useHistory) {
			const data = { ...history.state, desktop: state };
			if (push) history.pushState(data, "", path);
			else history.replaceState(data, "", location.href);
		}
		metadata();
	}
	function render(withMotion = false) {
		// Read layout once, before any writes; focusing does not repaint unchanged geometry.
		const width = desktop.clientWidth,
			height = desktop.clientHeight;
		const live = new Set(state.windows.map((w) => w.id));
		for (const [id, node] of nodes)
			if (!live.has(id)) {
				cleanups.get(id)?.();
				cleanups.delete(id);
				nodes.delete(id);
				transitions.remove(node, withMotion);
			}
		for (const [id, task] of taskNodes)
			if (!live.has(id)) {
				task.remove();
				taskNodes.delete(id);
			}
		for (const [id, controller] of pending)
			if (!live.has(id)) {
				controller.abort();
				pending.delete(id);
			}
		state.windows.forEach((win, index) => {
			const node = nodes.get(win.id);
			const active = win.id === state.active;
			const previous = node && painted.get(node);
			if (node) {
				const resizing = previous && previous.win.maximized !== win.maximized;
				const from =
					withMotion && options.animateWindow && resizing
						? node.getBoundingClientRect()
						: undefined;
				if (!previous || previous.active !== active) node.classList.toggle("active", active);
				if (!previous || previous.win.maximized !== win.maximized) {
					node.classList.toggle("maximized", win.maximized);
					query("[data-maximize]", node).setAttribute("aria-pressed", String(win.maximized));
				}
				if (!previous || previous.z !== index + 1) node.style.zIndex = String(index + 1);
				if (
					win.rect &&
					(!previous || previous.win.rect !== win.rect || previous.win.maximized !== win.maximized)
				)
					paintRect(node, clampRect(win.rect, width, height));
				if (!previous) transitions.show(node, withMotion);
				else if (from) transitions.resize(node, from);
				painted.set(node, { win, active, z: index + 1 });
			}
			let task = taskNodes.get(win.id);
			const newTask = !task;
			if (!task) {
				task = document.createElement("button");
				task.dataset.task = win.id;
				const span = document.createElement("span");
				span.textContent = registry.get(win.path)!.title;
				const icon = node?.querySelector("[data-window-icon]")?.cloneNode(true);
				if (icon) task.append(icon);
				task.append(span);
				task.title = span.textContent;
				task.setAttribute("aria-label", `${span.textContent}, window ${win.id.slice(7)}`);
				tasks.append(task);
				taskNodes.set(win.id, task);
			}
			if (!previous && !task.querySelector("[data-window-icon]")) {
				const icon = node?.querySelector("[data-window-icon]")?.cloneNode(true);
				if (icon) task.prepend(icon);
			}
			if (newTask || !previous || previous.active !== active) {
				task.classList.toggle("active", active);
				task.setAttribute("aria-pressed", String(active));
			}
		});
	}
	function dispatch(action: Action, push = true, focus = false) {
		if (destroyed || (action.type === "open" && !registry.has(action.path))) return;
		const next = reduce(state, action);
		if (next === state) return;
		state = next;
		render(true);
		save(push);
		if (focus) focusActive();
	}
	// Preserve geometry chosen while loading, including keyboard/pointer changes.
	function initializeGeometry(id: string, node: HTMLElement) {
		const current = state.windows.find((w) => w.id === id);
		if (!current || current.rect) return;
		const base = rect(node);
		const offset = (state.windows.findIndex((w) => w.id === id) % 8) * 18;
		state = reduce(state, {
			type: "geometry",
			id,
			rect: clampRect(
				{ ...base, x: base.x + offset, y: base.y + offset },
				desktop.clientWidth,
				desktop.clientHeight,
			),
		});
	}
	async function load(win: DesktopWindow, withMotion = false) {
		if (destroyed || nodes.has(win.id) || pending.has(win.id)) return;
		const controller = new AbortController();
		pending.set(win.id, controller);
		const app = registry.get(win.path)!;
		status.textContent = `Opening ${app.title}`;
		function present(node: HTMLElement) {
			const opening = withMotion && !nodes.has(win.id);
			mount(win, node);
			initializeGeometry(win.id, node);
			render(opening);
		}
		// Fast loads should mount once, without a flash of temporary window chrome.
		const loadingTimer = setTimeout(() => {
			const current = state.windows.find((w) => w.id === win.id);
			if (!current || controller.signal.aborted) return;
			const template = options.windowTemplate;
			if (!template) return;
			const placeholder = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
			placeholder.classList.add("window");
			query("h2", placeholder).textContent = app.title;
			query("[data-drag]", placeholder).setAttribute(
				"aria-label",
				`${app.title}. Arrow keys move; Enter maximizes.`,
			);
			for (const action of ["close", "maximize"])
				placeholder
					.querySelector(`[data-${action}]`)
					?.setAttribute("aria-label", `${action} ${app.title}`);
			present(placeholder);
			if (state.active === win.id) focusActive();
		}, 150);
		const cancelLoading = () => clearTimeout(loadingTimer);
		controller.signal.addEventListener("abort", cancelLoading, { once: true });
		try {
			const node = await options.load(app, controller.signal);
			if (controller.signal.aborted || !state.windows.some((w) => w.id === win.id)) return;
			clearTimeout(loadingTimer);
			present(node);
			save();
			if (state.active === win.id) {
				focusActive();
				followHash();
			}
			status.textContent = `${app.title} opened`;
		} catch {
			if (controller.signal.aborted) return;
			// Keep a keyboard-accessible retry and ordinary document navigation on failure.
			const node = document.createElement("section");
			node.dataset.window = "";
			node.className = "window";
			node.dataset.loadError = "";
			const heading = document.createElement("h2");
			heading.dataset.drag = "";
			heading.tabIndex = 0;
			heading.textContent = app.title;
			heading.id = "error-title";
			node.setAttribute("aria-labelledby", "error-title");
			const message = document.createElement("p");
			message.textContent = "This page could not be loaded.";
			const retry = document.createElement("button");
			retry.textContent = "Retry";
			retry.onclick = () => {
				nodes.get(win.id)?.remove();
				nodes.delete(win.id);
				void load(win);
			};
			const link = document.createElement("a");
			link.href = win.path;
			link.textContent = "Open as a page";
			link.dataset.native = "";
			const close = document.createElement("button");
			close.dataset.close = "";
			close.textContent = "Close";
			const maximize = document.createElement("button");
			maximize.dataset.maximize = "";
			maximize.hidden = true;
			node.append(heading, message, retry, link, close, maximize);
			present(node);
			focusActive();
			status.textContent = `Could not open ${app.title}`;
		} finally {
			controller.signal.removeEventListener("abort", cancelLoading);
			clearTimeout(loadingTimer);
			if (pending.get(win.id) === controller) pending.delete(win.id);
		}
	}
	function open(path: string) {
		if (destroyed || !registry.has(path)) return;
		closeLauncher();
		dispatch({ type: "open", path });
		const win = state.windows.find((w) => w.id === state.active)!;
		if (nodes.has(win.id)) focusActive();
		else void load(win, true);
	}
	function closeLauncher(restore = false) {
		if (!launcher.hidden) {
			launcher.hidden = true;
			toggle.setAttribute("aria-expanded", "false");
		}
		if (restore) toggle.focus();
	}
	function followHash() {
		if (!useHistory || !location.hash || !state.active) return;
		let fragment: string;
		try {
			fragment = decodeURIComponent(location.hash.slice(1));
		} catch {
			return;
		}
		const node = nodes.get(state.active);
		const target =
			node &&
			Array.from(node.querySelectorAll<HTMLElement>("[id]")).find(
				(el) => el.id === `${domPrefix}-${state.active}-${fragment}` || el.id === fragment,
			);
		if (target) {
			target.tabIndex = -1;
			target.scrollIntoView({ block: "start" });
			target.focus({ preventScroll: true });
		}
	}
	onRoot("click", (event) => {
		const target = event.target as HTMLElement;
		const node = target.closest<HTMLElement>("[data-instance]");
		const id = node?.dataset.instance;
		const link = target.closest<HTMLAnchorElement>("a[href]");
		if (
			link &&
			!link.hasAttribute("data-native") &&
			!event.metaKey &&
			!event.ctrlKey &&
			!event.shiftKey &&
			!event.altKey &&
			event.button === 0 &&
			!link.target &&
			!link.hasAttribute("download")
		) {
			if (useHistory && link.dataset.fragment && id) {
				event.preventDefault();
				dispatch({ type: "focus", id }, false);
				history.pushState(
					{ ...history.state, desktop: state },
					"",
					`${state.windows.find((w) => w.id === id)!.path}#${encodeURIComponent(link.dataset.fragment)}`,
				);
				followHash();
				return;
			}
			if (link.getAttribute("href")?.startsWith("#")) return;
			const url = new URL(link.href);
			if (url.origin === location.origin && registry.has(url.pathname)) {
				event.preventDefault();
				open(url.pathname);
				return;
			}
		}
		const button = target.closest<HTMLElement>("button, a[data-close]");
		if (!button) return;
		if (button.dataset.open) {
			open(button.dataset.open);
			return;
		}
		if (button.dataset.task) {
			dispatch({ type: "focus", id: button.dataset.task });
			focusActive();
			return;
		}
		if (button === toggle) {
			launcher.hidden = !launcher.hidden;
			toggle.setAttribute("aria-expanded", String(!launcher.hidden));
			if (!launcher.hidden) query("a", launcher).focus();
			return;
		}
		if (!id || !node) return;
		for (const type of ["close", "maximize"] as const)
			if (button.hasAttribute(`data-${type}`)) {
				event.preventDefault();
				dispatch({ type, id }, true, true);
				return;
			}
	});
	onRoot("focusin", (event) => {
		const node = (event.target as HTMLElement).closest<HTMLElement>("[data-instance]");
		if (node?.dataset.instance && state.active !== node.dataset.instance)
			dispatch({ type: "focus", id: node.dataset.instance });
	});
	onRoot("keydown", (event) => {
		delete desktop.dataset.pointerFocus;
		if (event.key === "Escape" && !launcher.hidden) {
			closeLauncher(true);
			return;
		}
		if (event.key === "F6") {
			event.preventDefault();
			const visible = [...state.windows].sort(
				(a, b) => Number(a.id.slice(7)) - Number(b.id.slice(7)),
			);
			if (!visible.length) {
				toggle.focus();
				return;
			}
			const i = visible.findIndex((w) => w.id === state.active);
			const next = visible[(i + (event.shiftKey ? -1 : 1) + visible.length) % visible.length];
			dispatch({ type: "focus", id: next.id }, true, true);
			return;
		}
		const target = event.target as HTMLElement;
		const node = target.closest<HTMLElement>("[data-instance]");
		if (!node) return;
		const win = state.windows.find((w) => w.id === node.dataset.instance)!;
		const moving = target.hasAttribute("data-drag"),
			resizing = target.hasAttribute("data-resize");
		if (moving && event.key === "Enter") {
			event.preventDefault();
			dispatch({ type: "maximize", id: win.id });
			return;
		}
		if ((!moving && !resizing) || win.maximized) return;
		const delta: Record<string, [number, number]> = {
			ArrowLeft: [-15, 0],
			ArrowRight: [15, 0],
			ArrowUp: [0, -15],
			ArrowDown: [0, 15],
		};
		const d = delta[event.key];
		if (!d) return;
		event.preventDefault();
		const r = rect(node);
		if (moving) {
			r.x += d[0];
			r.y += d[1];
		} else {
			r.width += d[0];
			r.height += d[1];
		}
		dispatch(
			{
				type: "geometry",
				id: win.id,
				rect: clampRect(r, desktop.clientWidth, desktop.clientHeight),
			},
			false,
		);
	});
	onRoot("pointerdown", (event) => {
		// Explicit focus after preventDefault can retain the browser's keyboard modality.
		desktop.dataset.pointerFocus = "";
		const target = event.target as HTMLElement;
		if (!launcher.contains(target) && !toggle.contains(target)) closeLauncher();
		const node = target.closest<HTMLElement>("[data-instance]");
		if (!node || event.button !== 0) return;
		const id = node.dataset.instance!;
		dispatch({ type: "focus", id });
		const handle = target.closest<HTMLElement>("[data-drag],[data-resize]");
		if (
			!handle ||
			(target.closest("button") && !handle.hasAttribute("data-resize")) ||
			state.windows.find((w) => w.id === id)?.maximized
		)
			return;
		event.preventDefault();
		transitions.finish(node);
		handle.focus();
		handle.setPointerCapture(event.pointerId);
		const end = startGesture(
			event,
			node,
			handle,
			desktop,
			(r) => dispatch({ type: "geometry", id, rect: r }, false),
			() => gestureCleanups.delete(end),
		);
		gestureCleanups.add(end);
	});
	onRoot("dblclick", (event) => {
		const target = event.target as HTMLElement;
		const node = target.closest<HTMLElement>("[data-instance]");
		if (node && target.closest("[data-drag]") && !target.closest("button"))
			dispatch({ type: "maximize", id: node.dataset.instance! });
	});
	onWindow("popstate", async (event) => {
		if (!useHistory) return;
		const ticket = ++navigation;
		transitions.finishAll();
		for (const [id, controller] of pending) {
			controller.abort();
			nodes.get(id)?.remove();
			nodes.delete(id);
		}
		pending.clear();
		const snapshot = readSnapshot(event.state?.desktop, (path) => registry.has(path));
		state = snapshot ?? emptyState();
		if (!snapshot && registry.has(location.pathname))
			state = reduce(state, { type: "open", path: location.pathname });
		render();
		await Promise.all(state.windows.map((win) => load(win)));
		if (destroyed || ticket !== navigation) return;
		metadata();
		focusActive();
		followHash();
	});
	onWindow("hashchange", followHash);
	let resizeFrame = 0;
	onWindow("resize", () => {
		cancelAnimationFrame(resizeFrame);
		resizeFrame = requestAnimationFrame(() => {
			const width = desktop.clientWidth,
				height = desktop.clientHeight;
			for (const win of state.windows) {
				const node = nodes.get(win.id);
				if (node && !win.maximized)
					state = reduce(state, {
						type: "geometry",
						id: win.id,
						rect: clampRect(win.rect ?? rect(node), width, height),
					});
			}
			render();
			save();
		});
	});
	if (initialWindow && initial && !initialWindow.rect)
		state = reduce(state, {
			type: "geometry",
			id: initialWindow.id,
			rect: clampRect(rect(initial), desktop.clientWidth, desktop.clientHeight),
		});
	initial = null;
	render();
	save();
	followHash();
	for (const win of state.windows) if (!nodes.has(win.id)) void load(win);

	return {
		open,
		dispatch(action: import("../core/model").Action) {
			if (action.type === "open") open(action.path);
			else dispatch(action);
		},
		getState: () => structuredClone(state),
		destroy() {
			if (destroyed) return;
			destroyed = true;
			navigation++;
			lifetime.abort();
			transitions.finishAll();
			cancelAnimationFrame(resizeFrame);
			for (const end of gestureCleanups) end();
			for (const controller of pending.values()) controller.abort();
			pending.clear();
			for (const cleanup of cleanups.values()) cleanup();
			cleanups.clear();
			for (const node of nodes.values()) node.remove();
			nodes.clear();
			for (const node of taskNodes.values()) node.remove();
			taskNodes.clear();
		},
	};
}
