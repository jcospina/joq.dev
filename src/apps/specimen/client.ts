export function mount(node: HTMLElement) {
	const button = node.querySelector<HTMLButtonElement>("[data-specimen-feedback]")!;
	const status = node.querySelector<HTMLOutputElement>("[data-specimen-status]")!;
	const feedback = () => {
		status.textContent = "Done. Your action was received.";
	};
	button.addEventListener("click", feedback);
	return () => button.removeEventListener("click", feedback);
}
