import { afterEach, expect, it, vi } from "vitest";
import { query } from "./dom";
import { createDesktop, createHTMLLoader } from "./index";

const frame =
	'<section data-window id="app" aria-labelledby="app-title"><header data-drag tabindex="0"><h2 id="app-title">App</h2><button data-maximize>Maximize</button><button data-close>Close</button></header><div class="window-body"><h1>Content</h1></div><button data-resize>Resize</button></section>';
const response = { ok: true, text: async () => `<html><body>${frame}</body></html>` };
const select = <T extends HTMLElement = HTMLElement>(selector: string) =>
	query<T>(selector, document);
const close = (id: number) =>
	select<HTMLButtonElement>(`[data-instance="window-${id}"] [data-close]`);
const openB = () => select<HTMLAnchorElement>("#open-b").click();
const status = (text: string) =>
	vi.waitFor(() => expect(select("#desktop-status").textContent).toBe(text));

let destroy: (() => void) | undefined;
afterEach(() => {
	destroy?.();
	vi.unstubAllGlobals();
});

function fixture() {
	document.body.innerHTML = `<main id="desktop">${frame}<a href="/b/" id="open-b">B</a></main><nav id="tasks"></nav><nav id="launcher" hidden></nav><button id="launcher-toggle"></button><div id="desktop-status"></div><template id="window-template">${frame}</template>`;
	history.replaceState(null, "", "/a/");
	const fetcher = vi.fn().mockResolvedValue(response);
	vi.stubGlobal("fetch", fetcher);
	const api = createDesktop({
		root: document,
		desktop: select("#desktop"),
		tasks: select("#tasks"),
		launcher: select("#launcher"),
		toggle: select<HTMLButtonElement>("#launcher-toggle"),
		status: select("#desktop-status"),
		apps: [
			{ id: "a", path: "/a/", title: "a" },
			{ id: "b", path: "/b/", title: "b" },
		],
		initialPath: "/a/",
		initialWindow: select("[data-window]"),
		windowTemplate: select<HTMLTemplateElement>("#window-template"),
		load: createHTMLLoader(document),
		history: true,
	});
	destroy = api.destroy;
	return fetcher;
}

it("loads on demand and releases closed content", async () => {
	const fetcher = fixture();
	expect(fetcher).not.toHaveBeenCalled();
	openB();
	expect(document.querySelectorAll("[data-instance]")).toHaveLength(1);
	await status("b opened");
	expect(fetcher).toHaveBeenCalledTimes(1);
	expect(location.pathname).toBe("/b/");
	expect(document.querySelectorAll("[data-instance]")).toHaveLength(2);
	const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
	expect(new Set(ids).size).toBe(ids.length);
	close(2).click();
	expect(document.querySelectorAll("[data-instance]")).toHaveLength(1);
	expect(location.pathname).toBe("/a/");
});

it("keeps ordinary navigation and a retry available after failed loads", async () => {
	const fetcher = fixture();
	fetcher.mockRejectedValueOnce(new Error("offline"));
	openB();
	await status("Could not open b");
	expect(select("[data-native]").getAttribute("href")).toBe("/b/");
	const retry = [...document.querySelectorAll("button")].find(
		(button) => button.textContent === "Retry",
	);
	expect(retry).toBeInstanceOf(HTMLButtonElement);
	retry?.click();
	await status("b opened");
	expect(fetcher).toHaveBeenCalledTimes(2);
});

it("cancels pending content when its window closes", async () => {
	const fetcher = fixture();
	const pending = Promise.withResolvers<typeof response>();
	fetcher.mockReturnValueOnce(pending.promise);
	openB();
	await vi.waitFor(() => expect(close(2)).toBeInstanceOf(HTMLButtonElement));
	close(2).click();
	pending.resolve(response);
	await Promise.resolve();
	await Promise.resolve();
	expect(document.querySelectorAll("[data-instance]")).toHaveLength(1);
});
