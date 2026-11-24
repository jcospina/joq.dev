import type { AppDefinition } from "../core/registry";
import { query } from "./dom";

export function cloneWindow(template: HTMLTemplateElement | undefined, app: AppDefinition) {
	const node = template?.content.firstElementChild?.cloneNode(true);
	if (!(node instanceof HTMLElement)) {
		return;
	}
	const { title } = app;
	node.toggleAttribute("data-hide-window-title", app.showWindowTitle === false);
	node.classList.add("window");
	node.dataset.title = title;
	query("h2", node).textContent = title;
	query("[data-drag]", node).setAttribute(
		"aria-label",
		`${title}. Arrow keys move; Enter maximizes.`,
	);
	for (const action of ["close", "maximize"]) {
		node.querySelector(`[data-${action}]`)?.setAttribute("aria-label", `${action} ${title}`);
	}
	node
		.querySelector("[data-resize]")
		?.setAttribute("aria-label", `Resize ${title} with arrow keys`);
	return node;
}

// Keep keyboard-accessible retry and ordinary document navigation available on failure.
export function failedWindow(
	document: Document,
	app: AppDefinition,
	retryLoad: () => void,
	template?: HTMLTemplateElement,
) {
	const node = cloneWindow(template, app) ?? defaultFailure(document, app);
	node.dataset.loadError = "";
	query<HTMLButtonElement>("[data-retry]", node).onclick = retryLoad;
	query<HTMLAnchorElement>("[data-native]", node).href = app.path;
	return node;
}

function defaultFailure(document: Document, app: AppDefinition) {
	const node = document.createElement("section");
	node.dataset.window = "";
	node.className = "window";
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
	retry.dataset.retry = "";
	const link = document.createElement("a");
	link.textContent = "Open as a page";
	link.dataset.native = "";
	const close = document.createElement("button");
	close.dataset.close = "";
	close.textContent = "Close";
	const maximize = document.createElement("button");
	maximize.dataset.maximize = "";
	maximize.hidden = true;
	node.append(heading, message, retry, link, close, maximize);
	return node;
}
