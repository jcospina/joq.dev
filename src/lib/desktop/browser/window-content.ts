import type { AppDefinition } from "../core/registry";
import { query } from "./dom";

export function loadingWindow(template: HTMLTemplateElement | undefined, title: string) {
	const node = template?.content.firstElementChild?.cloneNode(true);
	if (!(node instanceof HTMLElement)) {
		return;
	}
	node.classList.add("window");
	query("h2", node).textContent = title;
	query("[data-drag]", node).setAttribute(
		"aria-label",
		`${title}. Arrow keys move; Enter maximizes.`,
	);
	for (const action of ["close", "maximize"]) {
		node.querySelector(`[data-${action}]`)?.setAttribute("aria-label", `${action} ${title}`);
	}
	return node;
}

// Keep keyboard-accessible retry and ordinary document navigation available on failure.
export function failedWindow(document: Document, app: AppDefinition, retryLoad: () => void) {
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
	retry.onclick = retryLoad;
	const link = document.createElement("a");
	link.href = app.path;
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
