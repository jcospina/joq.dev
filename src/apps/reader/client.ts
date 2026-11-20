import { query } from "../../site/dom";
import { defaultReadingSize, readingSizes } from "../../site/reading-sizes";

export function mount(node: HTMLElement) {
	const button = query<HTMLButtonElement>("[data-text-size]", node);
	const text = query(".article-document", node);
	function changeTextSize() {
		const index = readingSizes.findIndex(({ variant }) => variant === text.dataset.typography);
		const next = readingSizes[(index + 1) % readingSizes.length] ?? defaultReadingSize;
		text.dataset.typography = next.variant;
		button.setAttribute("aria-label", `Text size ${next.label.toLowerCase()}. Change size`);
	}
	button.addEventListener("click", changeTextSize);
	return () => button.removeEventListener("click", changeTextSize);
}
