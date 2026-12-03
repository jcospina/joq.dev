import { clampRect, resizeRect } from "../core/model";
import type { Desktop } from "./desktop";
import { query } from "./dom";
import { rect } from "./geometry";
import { startGesture } from "./gestures";
import { historyData, historyUrl } from "./page-history";

const deltas: Record<string, [number, number]> = {
	ArrowLeft: [-15, 0],
	ArrowRight: [15, 0],
	ArrowUp: [0, -15],
	ArrowDown: [0, 15],
};

function plainLink(event: MouseEvent, link: HTMLAnchorElement) {
	return (
		event.button === 0 &&
		!event.metaKey &&
		!event.ctrlKey &&
		!event.shiftKey &&
		!event.altKey &&
		!link.target &&
		!link.hasAttribute("data-native") &&
		!link.hasAttribute("download")
	);
}

function followLink(api: Desktop, event: MouseEvent, link: HTMLAnchorElement, id?: string) {
	const fragment = link.dataset.fragment;
	const win = id && api.state.windows.find((item) => item.id === id);
	const { history, location } = api.window;
	if (api.useHistory && fragment && win) {
		event.preventDefault();
		api.dispatch({ type: "focus", id: win.id }, false);
		history.pushState(
			historyData(api),
			"",
			`${historyUrl(api, win.path)}#${encodeURIComponent(fragment)}`,
		);
		api.followHash();
		return true;
	}
	if (link.getAttribute("href")?.startsWith("#")) {
		return true;
	}
	const url = new URL(link.href);
	if (url.origin === location.origin && api.registry.has(url.pathname)) {
		event.preventDefault();
		api.open(url.pathname);
		return true;
	}
	return false;
}

function operateWindow(api: Desktop, event: MouseEvent, button: HTMLElement, id: string) {
	for (const type of ["close", "maximize"] as const) {
		if (button.hasAttribute(`data-${type}`)) {
			event.preventDefault();
			api.dispatch({ type, id }, true, true);
			return;
		}
	}
}

function toggleLauncher(api: Desktop) {
	const { launcher, toggle } = api.options;
	if (!launcher || !toggle) {
		return;
	}
	launcher.hidden = !launcher.hidden;
	toggle.setAttribute("aria-expanded", String(!launcher.hidden));
	if (!launcher.hidden) {
		query("a", launcher).focus();
	}
}

function click(api: Desktop, event: MouseEvent) {
	const { target } = event;
	if (!(target instanceof api.window.Element)) {
		return;
	}
	const id = target.closest<HTMLElement>("[data-instance]")?.dataset.instance;
	const link = target.closest<HTMLAnchorElement>("a[href]");
	if (link && plainLink(event, link) && followLink(api, event, link, id)) {
		return;
	}
	const button = target.closest<HTMLElement>("button, a[data-close]");
	if (!button) {
		return;
	}
	if (button.dataset.open) {
		api.open(button.dataset.open);
	} else if (button.dataset.task) {
		api.dispatch({ type: "focus", id: button.dataset.task });
		api.focusActive();
	} else if (button === api.options.toggle) {
		toggleLauncher(api);
	} else if (id) {
		operateWindow(api, event, button, id);
	}
}

function cycleFocus(api: Desktop, event: KeyboardEvent) {
	event.preventDefault();
	const visible = [...api.state.windows].sort(
		(a, b) => Number(a.id.slice(7)) - Number(b.id.slice(7)),
	);
	const index = visible.findIndex((win) => win.id === api.state.active);
	const next = visible[(index + (event.shiftKey ? -1 : 1) + visible.length) % visible.length];
	if (next) {
		api.dispatch({ type: "focus", id: next.id }, true, true);
	} else {
		api.focusActive();
	}
}

function keyboardGeometry(api: Desktop, event: KeyboardEvent, target: Element, node: HTMLElement) {
	const win = api.state.windows.find((item) => item.id === node.dataset.instance);
	if (!win) {
		return;
	}
	const moving = target.hasAttribute("data-drag");
	if (moving && event.key === "Enter") {
		event.preventDefault();
		api.dispatch({ type: "maximize", id: win.id });
		return;
	}
	const delta = deltas[event.key];
	if (!delta || win.maximized || (!moving && !target.hasAttribute("data-resize"))) {
		return;
	}
	event.preventDefault();
	const start = rect(node);
	const [dx, dy] = delta;
	const { clientWidth, clientHeight } = api.options.desktop;
	const next = moving
		? clampRect({ ...start, x: start.x + dx, y: start.y + dy }, clientWidth, clientHeight)
		: resizeRect(start, target.getAttribute("data-resize") || "se", delta, {
				width: clientWidth,
				height: clientHeight,
			});
	api.dispatch({ type: "geometry", id: win.id, rect: next, custom: true }, false);
}

function keydown(api: Desktop, event: KeyboardEvent) {
	delete api.options.desktop.dataset.pointerFocus;
	if (event.key === "Escape" && api.options.launcher?.hidden === false) {
		api.closeLauncher(true);
		return;
	}
	if (event.key === "F6") {
		cycleFocus(api, event);
		return;
	}
	const { target } = event;
	if (target instanceof api.window.Element) {
		const node = target.closest<HTMLElement>("[data-instance]");
		if (node) {
			keyboardGeometry(api, event, target, node);
		}
	}
}

function gesture(api: Desktop, event: PointerEvent, node: HTMLElement, handle: HTMLElement) {
	const id = node.dataset.instance;
	if (!id) {
		return;
	}
	event.preventDefault();
	api.view.transitions.finish(node);
	handle.focus();
	handle.setPointerCapture(event.pointerId);
	const end = startGesture({
		event,
		node,
		handle,
		desktop: api.options.desktop,
		onCommit: (rect) => api.dispatch({ type: "geometry", id, rect, custom: true }, false),
		onEnd: () => api.gestures.delete(end),
	});
	api.gestures.add(end);
}

function pointerdown(api: Desktop, event: PointerEvent) {
	const { desktop, launcher, toggle } = api.options;
	desktop.dataset.pointerFocus = "";
	const { target } = event;
	if (!(target instanceof api.window.Element)) {
		return;
	}
	if (launcher && toggle && !launcher.contains(target) && !toggle.contains(target)) {
		api.closeLauncher();
	}
	const node = target.closest<HTMLElement>("[data-instance]");
	const id = node?.dataset.instance;
	if (!node || !id || event.button !== 0) {
		return;
	}
	api.dispatch({ type: "focus", id });
	const handle = target.closest<HTMLElement>("[data-drag],[data-resize]");
	if (handle && canDrag(api, target, handle, id)) {
		gesture(api, event, node, handle);
	}
}

function canDrag(api: Desktop, target: Element, handle: HTMLElement, id: string) {
	const interactive = target.closest("button, input, a, select, summary") !== null;
	const maximized = api.state.windows.find((win) => win.id === id)?.maximized;
	return (!interactive || handle.hasAttribute("data-resize")) && !maximized;
}

function focusin(api: Desktop, event: FocusEvent) {
	if (event.target instanceof api.window.Element) {
		const id = event.target.closest<HTMLElement>("[data-instance]")?.dataset.instance;
		if (id && api.state.active !== id) {
			api.dispatch({ type: "focus", id });
		}
	}
}

function doubleClick(api: Desktop, event: MouseEvent) {
	const { target } = event;
	if (
		target instanceof api.window.Element &&
		target.closest("[data-drag]") &&
		!target.closest("button, input, a, select, summary")
	) {
		const id = target.closest<HTMLElement>("[data-instance]")?.dataset.instance;
		if (id) {
			api.dispatch({ type: "maximize", id });
		}
	}
}

export function bindInputs(api: Desktop) {
	const options = { signal: api.lifetime.signal };
	const { root } = api.options;
	function on<K extends keyof HTMLElementEventMap>(
		name: K,
		listener: (event: HTMLElementEventMap[K]) => void,
	) {
		root.addEventListener(name, listener as EventListener, options);
	}
	on("click", (event) => click(api, event));
	on("focusin", (event) => focusin(api, event));
	on("keydown", (event) => keydown(api, event));
	on("pointerdown", (event) => pointerdown(api, event));
	on("dblclick", (event) => doubleClick(api, event));
	api.window.addEventListener("popstate", (event) => void api.restore(event.state), options);
	api.window.addEventListener("hashchange", () => api.followHash(), options);
	api.window.addEventListener("resize", () => api.resize(), options);
}
