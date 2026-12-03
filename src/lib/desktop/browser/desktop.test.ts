import { afterEach, describe, expect, it, vi } from "vitest";
import { query } from "./dom";
import { createDesktop, createHTMLLoader, type DesktopHandle, type DesktopOptions } from "./index";

const frame = () => {
	const node = document.createElement("section");
	node.innerHTML =
		'<header data-drag tabindex="0"><h2 id="title">App</h2><button data-maximize>Maximize</button><button data-close>Close</button></header><button data-resize>Resize</button>';
	node.dataset.window = "";
	node.setAttribute("aria-labelledby", "title");
	return node;
};
const disposals: (() => void)[] = [];
function fixture(overrides: Partial<DesktopOptions> = {}) {
	const root = document.createElement("div");
	root.innerHTML =
		'<main></main><nav></nav><aside hidden><a href="/a/">A</a></aside><button></button><output></output>';
	document.body.append(root);
	const desktop = query("main", root);
	Object.defineProperties(desktop, { clientWidth: { value: 1000 }, clientHeight: { value: 800 } });
	const load = vi.fn(async () => frame());
	const api = createDesktop({
		root,
		desktop,
		tasks: query("nav", root),
		launcher: query("aside", root),
		toggle: query<HTMLButtonElement>("button", root),
		status: query("output", root),
		apps: [
			{ id: "a", path: "/a/", title: "A" },
			{ id: "b", path: "/b/", title: "B" },
		],
		load,
		...overrides,
	});
	disposals.push(() => {
		api.destroy();
		root.remove();
	});
	return { root, desktop, load, api };
}
function activeId(api: DesktopHandle) {
	const { active } = api.getState();
	if (active === null) {
		throw new Error("Expected an active desktop window");
	}
	return active;
}

afterEach(() => {
	for (const dispose of disposals.splice(0)) {
		dispose();
	}
	vi.restoreAllMocks();
	vi.useRealTimers();
});
const settle = async () => {
	await Promise.resolve();
	await Promise.resolve();
	await Promise.resolve();
};

it("loads custom content, reuses resources and releases app effects on close", async () => {
	const cleanup = vi.fn();
	const mount = vi.fn(() => cleanup);
	const { api, desktop, load } = fixture({ mount });
	api.open("/a/");
	await settle();
	api.open("/a/");
	expect(load).toHaveBeenCalledTimes(1);
	expect(mount).toHaveBeenCalledTimes(1);
	expect(desktop.firstElementChild?.hasAttribute("hidden")).toBe(false);
	query<HTMLButtonElement>("[data-close]", desktop).click();
	expect(cleanup).toHaveBeenCalledTimes(1);
	expect(desktop.children).toHaveLength(0);
	expect(api.getState().windows).toHaveLength(0);
});
it("isolates two desktops and leaves routing and document metadata to the host by default", async () => {
	history.replaceState({ host: 42 }, "", "/host/");
	document.title = "Host";
	const first = fixture(),
		second = fixture();
	first.api.open("/a/");
	second.api.open("/a/");
	await settle();
	const labels = [first, second].map(({ desktop }) =>
		query("[data-instance]", desktop).getAttribute("aria-labelledby"),
	);
	expect(new Set(labels).size).toBe(2);
	for (const label of labels) {
		expect(label && document.getElementById(label)).toBeInstanceOf(HTMLElement);
	}
	query<HTMLButtonElement>("[data-close]", first.desktop).click();
	expect(first.api.getState().windows).toHaveLength(0);
	expect(second.api.getState().windows).toHaveLength(1);
	expect(location.pathname).toBe("/host/");
	expect(history.state).toEqual({ host: 42 });
	expect(document.title).toBe("Host");
});
it("aborts closed requests and ignores late content even if the loader ignores cancellation", async () => {
	const loading = Promise.withResolvers<HTMLElement>();
	const signals: AbortSignal[] = [];
	const mount = vi.fn();
	const { api, desktop } = fixture({
		mount,
		load: (_app, signal) => {
			signals.push(signal);
			return loading.promise;
		},
	});
	api.open("/a/");
	api.dispatch({ type: "close", id: activeId(api) });
	expect(signals[0]?.aborted).toBe(true);
	loading.resolve(frame());
	await settle();
	expect(desktop.children).toHaveLength(0);
	expect(mount).not.toHaveBeenCalled();
});
it("disposes listeners, mounted effects, and pending loads and supports a new instance in the same shell", async () => {
	const cleanup = vi.fn();
	const active = vi.fn();
	const { api, root, desktop } = fixture({ mount: () => cleanup, onActiveChange: active });
	api.open("/a/");
	await settle();
	const link = document.createElement("button");
	link.dataset.open = "/b/";
	root.append(link);
	api.destroy();
	api.destroy();
	const calls = active.mock.calls.length;
	link.click();
	api.open("/b/");
	expect(cleanup).toHaveBeenCalledTimes(1);
	expect(desktop.children).toHaveLength(0);
	expect(active).toHaveBeenCalledTimes(calls);
	const next = createDesktop({
		root,
		desktop,
		tasks: query("nav", root),
		launcher: query("aside", root),
		toggle: query<HTMLButtonElement>("button", root),
		status: query("output", root),
		apps: [{ id: "b", path: "/b/", title: "B" }],
		load: async () => frame(),
	});
	disposals.push(next.destroy);
	link.click();
	await settle();
	expect(next.getState().windows).toHaveLength(1);
	expect(desktop.children).toHaveLength(1);
});
it("does not mount or notify after destruction during a load", async () => {
	const loading = Promise.withResolvers<HTMLElement>();
	const signals: AbortSignal[] = [];
	const mount = vi.fn(),
		active = vi.fn();
	const { api, desktop } = fixture({
		mount,
		onActiveChange: active,
		load: (_app, signal) => {
			signals.push(signal);
			return loading.promise;
		},
	});
	api.open("/a/");
	api.destroy();
	expect(signals[0]?.aborted).toBe(true);
	const calls = active.mock.calls.length;
	loading.resolve(frame());
	await settle();
	expect(mount).not.toHaveBeenCalled();
	expect(active).toHaveBeenCalledTimes(calls);
	expect(desktop.children).toHaveLength(0);
});
it("keeps caller mutations out of live state and rejects unknown resources", () => {
	const { api, load } = fixture();
	api.open("/missing/");
	expect(load).not.toHaveBeenCalled();
	api.open("/a/");
	const snapshot = api.getState();
	snapshot.windows.length = 0;
	expect(api.getState().windows).toHaveLength(1);
});
it("preserves host history fields and restores a workspace on browser navigation", async () => {
	history.replaceState({ host: 42 }, "", "/host/");
	const { api } = fixture({ history: true });
	api.open("/a/");
	await settle();
	const snapshot: unknown = structuredClone(history.state);
	api.open("/b/");
	await settle();
	expect(history.state).toMatchObject({ host: 42 });
	window.dispatchEvent(new PopStateEvent("popstate", { state: snapshot }));
	await settle();
	expect(api.getState().windows.map((w) => w.path)).toEqual(["/a/"]);
});
it("restores pending windows silently while a user-opened window still animates", async () => {
	vi.useFakeTimers();
	const snapshot = {
		windows: [{ id: "window-1", path: "/a/", maximized: false }],
		sequence: 1,
		active: "window-1",
	};
	history.replaceState({ desktop: snapshot }, "", "/a/");
	const restoredContent = Promise.withResolvers<HTMLElement>();
	const animateWindow = vi.fn<NonNullable<DesktopOptions["animateWindow"]>>();
	const template = document.createElement("template");
	template.content.append(frame());
	const { api } = fixture({
		history: true,
		windowTemplate: template,
		load: (app) => (app.path === "/a/" ? restoredContent.promise : Promise.resolve(frame())),
		animateWindow,
	});
	await vi.advanceTimersByTimeAsync(150);
	expect(animateWindow).not.toHaveBeenCalled();
	api.open("/b/");
	await settle();
	expect(animateWindow).toHaveBeenCalledTimes(1);
	expect(animateWindow.mock.calls[0]?.[1]).toBe("open");
	restoredContent.resolve(frame());
	await settle();
	expect(animateWindow).toHaveBeenCalledTimes(1);

	api.dispatch({ type: "close", id: "window-1" });
	animateWindow.mockClear();
	window.dispatchEvent(new PopStateEvent("popstate", { state: { desktop: snapshot } }));
	await settle();
	expect(api.getState().windows).toMatchObject(snapshot.windows);
	expect(animateWindow).not.toHaveBeenCalled();
});
it("supports keyboard geometry, maximizing and focus fallback", async () => {
	const { api, desktop } = fixture();
	api.open("/a/");
	await settle();
	const handle = query("[data-drag]", desktop);
	handle.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
	expect(api.getState().windows[0]?.rect?.x).toBe(15);
	handle.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
	expect(api.getState().windows[0]?.maximized).toBe(true);
	api.open("/b/");
	await settle();
	api.dispatch({ type: "close", id: activeId(api) });
	expect(api.getState().windows.find((w) => w.id === api.getState().active)?.path).toBe("/a/");
});
it("lets apps place again the windows a visitor never moved", async () => {
	const chosen = { x: 60, y: 70, width: 600, height: 500 };
	const { api, desktop } = fixture({
		initialState: {
			windows: [
				{ id: "window-1", path: "/a/", maximized: false, rect: { ...chosen, x: 40 } },
				{ id: "window-2", path: "/b/", maximized: false, rect: chosen, custom: true },
			],
			active: "window-2",
			sequence: 2,
		},
	});
	await settle();
	const win = (id: string) => api.getState().windows.find((item) => item.id === id);
	expect(win("window-1")).toMatchObject({ rect: { x: 0, y: 0, width: 290, height: 230 } });
	expect(win("window-2")).toMatchObject({ rect: chosen, custom: true });
	const handle = query('[data-instance="window-1"] [data-drag]', desktop);
	const press = (key: string) =>
		handle.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
	press("ArrowLeft");
	expect(win("window-1")?.custom).toBeUndefined();
	press("ArrowRight");
	expect(win("window-1")?.custom).toBe(true);
});
it("treats bounds the host remembers as the visitor's", async () => {
	const chosen = { x: 60, y: 70, width: 600, height: 500 };
	const { api } = fixture({ preferredRect: () => chosen });
	api.open("/a/");
	await settle();
	expect(api.getState().windows[0]).toMatchObject({ rect: chosen, custom: true });
});
describe("maximized address parameter", () => {
	const full = { history: true, maximizedParam: "full", historySearch: "?lab=true" } as const;
	const address = () => `${location.pathname}${location.search}`;
	afterEach(() => history.replaceState(null, "", "/"));

	it("opens a shared link full screen and follows the active window", async () => {
		history.replaceState(null, "", "/a/?lab=true&full=true");
		const { api, desktop } = fixture({ ...full, initialPath: "/a/" });
		await settle();
		const [a] = api.getState().windows;
		expect(a?.maximized).toBe(true);
		expect(address()).toBe("/a/?lab=true&full=true");
		query<HTMLButtonElement>("[data-maximize]", desktop).click();
		expect(address()).toBe("/a/?lab=true");
		query<HTMLButtonElement>("[data-maximize]", desktop).click();
		api.open("/b/");
		await settle();
		expect(address()).toBe("/b/?lab=true");
		api.dispatch({ type: "focus", id: a?.id ?? "" });
		expect(address()).toBe("/a/?lab=true&full=true");
	});
	it("writes a saved full-screen window into a plain address", () => {
		history.replaceState(null, "", "/a/");
		const saved = { id: "window-1", path: "/a/", maximized: true };
		fixture({ ...full, initialState: { windows: [saved], active: saved.id, sequence: 1 } });
		expect(address()).toBe("/a/?full=true");
	});
	it("maximizes on browser navigation to a full-screen entry without desktop state", async () => {
		history.replaceState(null, "", "/a/");
		const { api } = fixture({ ...full, initialPath: "/a/" });
		history.replaceState(null, "", "/b/?full=true");
		window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
		await settle();
		expect(api.getState().windows).toMatchObject([{ path: "/b/", maximized: true }]);
	});
});

describe("optional HTML loader", () => {
	it("extracts only window markup and reports invalid documents and HTTP failures", async () => {
		const fetcher = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				text: async () =>
					`<html><body>${frame().outerHTML}<script>throw new Error('never execute')</script></body></html>`,
			})
			.mockResolvedValueOnce({ ok: true, text: async () => "<p>Missing window</p>" })
			.mockResolvedValueOnce({ ok: false });
		const load = createHTMLLoader(document, fetcher);
		const signal = new AbortController().signal;
		const node = await load({ path: "/a/" }, signal);
		expect(node.ownerDocument).toBe(document);
		expect(node.isConnected).toBe(false);
		expect(node.querySelector("script")).toBeNull();
		expect(fetcher).toHaveBeenCalledWith("/a/", { signal });
		await expect(load({ path: "/a/" }, signal)).rejects.toThrow("Missing window");
		await expect(load({ path: "/a/" }, signal)).rejects.toThrow("Page unavailable");
	});
});
