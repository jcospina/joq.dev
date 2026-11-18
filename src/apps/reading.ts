import { query } from "../site/dom";

export function mountReading(node: HTMLElement) {
	const abort = new AbortController();
	node.addEventListener(
		"click",
		(event) => {
			const button = (event.target as Element).closest("button");
			if (!button) return;
			if (button.hasAttribute("data-read") || button.hasAttribute("data-back")) {
				const reading = button.hasAttribute("data-read");
				query("[data-writing-index]", node).hidden = reading;
				query("[data-reading-sample]", node).hidden = !reading;
				query(reading ? "[data-back]" : "[data-read]", node).focus();
			}
			if (button.hasAttribute("data-text-size")) {
				const size = Number(node.dataset.size ?? 18);
				const next = size >= 24 ? 16 : size + 2;
				node.dataset.size = String(next);
				node.style.setProperty("--reading-size", `${next}px`);
				button.setAttribute("aria-label", `Text size ${next} pixels; change size`);
			}
		},
		{ signal: abort.signal },
	);
	return () => abort.abort();
}
