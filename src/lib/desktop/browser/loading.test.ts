import { expect, it, vi } from "vitest";
import { createDesktop, createHTMLLoader } from "./index";

it("loads on demand, releases closed content, and handles failed loads with a retry", async () => {
	const frame = `<section data-window id="app" aria-labelledby="app-title"><header data-drag tabindex="0"><h2 id="app-title">App</h2><button data-minimize>Minimize</button><button data-maximize>Maximize</button><button data-close>Close</button></header><div class="window-body"><h1>Content</h1></div><button data-resize>Resize</button></section>`;
	document.head.innerHTML =
		'<title>Desktop</title><meta name="description"><meta property="og:title"><meta property="og:description"><meta property="og:url"><link rel="canonical"><script data-page-schema type="application/ld+json"></script>';
	document.body.innerHTML = `<main id="desktop" data-initial-path="/a/">${frame}<a href="/b/" id="open-b">B</a></main><nav id="tasks"></nav><nav id="launcher" hidden></nav><button id="launcher-toggle"></button><div id="desktop-status"></div><time id="clock"></time><template id="window-template">${frame}</template><script id="app-registry" type="application/json">${JSON.stringify(["a", "b"].map((id) => ({ id, path: `/${id}/`, title: id, description: id, icon: "apps", view: "apps" })))}</script>`;
	history.replaceState(null, "", "/a/");
	const clock = vi
		.spyOn(globalThis, "setInterval")
		.mockImplementation(() => 0 as unknown as ReturnType<typeof setInterval>);
	const fetcher = vi
		.fn()
		.mockResolvedValue({ ok: true, text: async () => `<html><body>${frame}</body></html>` });
	vi.stubGlobal("fetch", fetcher);
	const query = <T extends HTMLElement = HTMLElement>(selector: string) =>
		document.querySelector<T>(selector)!;
	const api = createDesktop({
		root: document,
		desktop: query("#desktop"),
		tasks: query("#tasks"),
		launcher: query("#launcher"),
		toggle: query<HTMLButtonElement>("#launcher-toggle"),
		status: query("#desktop-status"),
		apps: JSON.parse(query("#app-registry").textContent!),
		initialPath: "/a/",
		initialWindow: query("[data-window]"),
		windowTemplate: query<HTMLTemplateElement>("#window-template"),
		load: createHTMLLoader(document),
		history: true,
	});
	expect(fetcher).not.toHaveBeenCalled();
	document.querySelector<HTMLAnchorElement>("#open-b")!.click();
	expect(document.querySelectorAll("[data-instance]")).toHaveLength(1);
	await vi.waitFor(() =>
		expect(document.querySelector("#desktop-status")?.textContent).toBe("b opened"),
	);
	expect(fetcher).toHaveBeenCalledTimes(1);
	expect(location.pathname).toBe("/b/");
	expect(document.querySelectorAll("[data-instance]")).toHaveLength(2);
	const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
	expect(new Set(ids).size).toBe(ids.length);
	document
		.querySelector<HTMLButtonElement>(
			'.window.active [data-close], [data-instance="window-2"] [data-close]',
		)!
		.click();
	expect(document.querySelectorAll("[data-instance]")).toHaveLength(1);
	expect(location.pathname).toBe("/a/");
	fetcher.mockRejectedValueOnce(new Error("offline"));
	document.querySelector<HTMLAnchorElement>("#open-b")!.click();
	await vi.waitFor(() =>
		expect(document.querySelector("#desktop-status")?.textContent).toBe("Could not open b"),
	);
	expect(document.querySelector("[data-native]")?.getAttribute("href")).toBe("/b/");
	const retry = [...document.querySelectorAll("button")].find((b) => b.textContent === "Retry")!;
	retry.click();
	await vi.waitFor(() =>
		expect(document.querySelector("#desktop-status")?.textContent).toBe("b opened"),
	);
	expect(fetcher).toHaveBeenCalledTimes(3);
	// A pending request is cancellable and never resurrects a closed window.
	document.querySelector<HTMLButtonElement>('[data-instance="window-3"] [data-close]')!.click();
	let resolve: (value: unknown) => void = () => {};
	fetcher.mockImplementationOnce(
		() =>
			new Promise((r) => {
				resolve = r;
			}),
	);
	document.querySelector<HTMLAnchorElement>("#open-b")!.click();
	await vi.waitFor(() =>
		expect(document.querySelector('[data-instance="window-4"] [data-close]')).not.toBeNull(),
	);
	document.querySelector<HTMLButtonElement>('[data-instance="window-4"] [data-close]')!.click();
	resolve({ ok: true, text: async () => `<html><body>${frame}</body></html>` });
	await Promise.resolve();
	await Promise.resolve();
	expect(document.querySelectorAll("[data-instance]")).toHaveLength(1);
	api.destroy();
	clock.mockRestore();
	vi.unstubAllGlobals();
});
