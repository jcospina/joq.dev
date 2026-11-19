import { query } from "../../site/dom";

export function mount(node: HTMLElement) {
	const button = query<HTMLButtonElement>("[data-specimen-feedback]", node);
	const status = query<HTMLOutputElement>("[data-specimen-status]", node);
	const feedback = () => {
		status.textContent = "Done. Your action was received.";
	};
	button.addEventListener("click", feedback);
	return () => button.removeEventListener("click", feedback);
}
