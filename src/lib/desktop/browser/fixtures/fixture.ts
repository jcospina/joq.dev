import { createDesktop } from "../index";

// A host contract only: no production routes, views, styles, storage, or app behavior.
function frame() {
	const node = document.createElement("section");
	node.dataset.window = "";
	node.innerHTML =
		'<header data-drag tabindex="0"><h2>Mock resource</h2></header><button data-maximize>Maximize</button><button data-close>Close</button><button data-resize>Resize</button>';
	return node;
}
function requiredElement<K extends keyof HTMLElementTagNameMap>(root: HTMLElement, tag: K) {
	const element = root.querySelector(tag);
	if (!element) {
		throw new Error(`Missing fixture element: ${tag}`);
	}
	return element;
}

function createFixture() {
	const root = document.createElement("div");
	root.innerHTML =
		'<main data-surface></main><nav></nav><aside hidden></aside><button data-toggle>Launcher</button><output role="status"></output>';
	document.body.append(root);
	const stats = { loads: 0, mounts: 0, cleanups: 0 };
	const api = createDesktop({
		root,
		desktop: requiredElement(root, "main"),
		tasks: requiredElement(root, "nav"),
		launcher: requiredElement(root, "aside"),
		toggle: requiredElement(root, "button"),
		status: requiredElement(root, "output"),
		apps: Array.from({ length: 20 }, (_, i) => ({
			id: `mock-${i}`,
			path: `/mock-${i}/`,
			title: `Mock ${i}`,
		})),
		async load() {
			stats.loads++;
			return frame();
		},
		mount() {
			stats.mounts++;
			return () => stats.cleanups++;
		},
	});
	return { api, stats };
}

declare global {
	interface Window {
		fixture: ReturnType<typeof createFixture>;
	}
}

window.fixture = createFixture();
