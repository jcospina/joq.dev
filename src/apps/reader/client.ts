import { query } from "../../site/dom";

export function mount(node: HTMLElement) {
	const button = query<HTMLButtonElement>("[data-text-size]", node);
	function changeTextSize() {
		const size = Number(node.dataset.size ?? 18);
		const next = size >= 24 ? 16 : size + 2;
		node.dataset.size = String(next);
		node.style.setProperty("--reading-size", `${next}px`);
		button.setAttribute("aria-label", `Text size ${next} pixels; change size`);
	}
	button.addEventListener("click", changeTextSize);
	return () => button.removeEventListener("click", changeTextSize);
}
