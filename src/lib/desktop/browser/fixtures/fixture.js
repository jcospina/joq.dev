import { createDesktop } from "../index.ts";

// A host contract only: no production routes, views, styles, storage, or app behavior.
function frame() {
	const node = document.createElement("section");
	node.dataset.window = "";
	node.innerHTML =
		'<header data-drag tabindex="0"><h2>Mock resource</h2></header><button data-minimize>Minimize</button><button data-maximize>Maximize</button><button data-close>Close</button><button data-resize>Resize</button>';
	return node;
}
window.createFixture = (historyEnabled = false) => {
	const root = document.createElement("div");
	root.innerHTML =
		'<main data-surface></main><nav></nav><aside hidden></aside><button data-toggle>Launcher</button><output role="status"></output>';
	document.body.append(root);
	const stats = { loads: 0, mounts: 0, cleanups: 0, aborted: 0 };
	let mode = "normal";
	let release;
	const api = createDesktop({
		root,
		desktop: root.querySelector("main"),
		tasks: root.querySelector("nav"),
		launcher: root.querySelector("aside"),
		toggle: root.querySelector("button"),
		status: root.querySelector("output"),
		history: historyEnabled,
		apps: Array.from({ length: 20 }, (_, i) => ({
			id: `mock-${i}`,
			path: `/mock-${i}/`,
			title: `Mock ${i}`,
		})),
		async load(_app, signal) {
			stats.loads++;
			signal.addEventListener("abort", () => stats.aborted++, { once: true });
			if (mode === "fail") throw new Error("Mock load failure");
			if (mode === "pending")
				await new Promise((resolve) => {
					release = resolve;
				});
			return frame();
		},
		mount() {
			stats.mounts++;
			return () => stats.cleanups++;
		},
	});
	return {
		api,
		stats,
		root,
		setMode(value) {
			mode = value;
		},
		release() {
			release?.();
		},
	};
};
window.fixture = window.createFixture(new URLSearchParams(location.search).has("history"));
