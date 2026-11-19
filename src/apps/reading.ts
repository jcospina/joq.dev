import { query } from "../site/dom";

function showReading(node: HTMLElement, reading: boolean) {
	query("[data-writing-index]", node).hidden = reading;
	query("[data-reading-sample]", node).hidden = !reading;
	query(reading ? "[data-back]" : "[data-read]", node).focus();
}

function changeTextSize(node: HTMLElement, button: HTMLButtonElement) {
	const size = Number(node.dataset.size ?? 18);
	const next = size >= 24 ? 16 : size + 2;
	node.dataset.size = String(next);
	node.style.setProperty("--reading-size", `${next}px`);
	button.setAttribute("aria-label", `Text size ${next} pixels; change size`);
}

function onReadingClick(event: MouseEvent, node: HTMLElement) {
	if (!(event.target instanceof Element)) {
		return;
	}
	const button = event.target.closest("button");
	if (!button) {
		return;
	}
	if (button.hasAttribute("data-read") || button.hasAttribute("data-back")) {
		showReading(node, button.hasAttribute("data-read"));
	}
	if (button.hasAttribute("data-text-size")) {
		changeTextSize(node, button);
	}
}

export function mountReading(node: HTMLElement) {
	const abort = new AbortController();
	node.addEventListener("click", (event) => onReadingClick(event, node), { signal: abort.signal });
	return () => abort.abort();
}
