// Apps can expose existing local commands or supply a template of desktop actions.
export function showAppActions(app: HTMLElement, slot: HTMLElement) {
	const lifetime = new AbortController();
	const nodes: Element[] = [];
	const sources = [...app.querySelectorAll<HTMLElement>("[data-context-action]")];
	const template = app.querySelector<HTMLTemplateElement>("template[data-context-actions]");
	if (template) {
		const copy = template.content.cloneNode(true) as DocumentFragment;
		for (const child of copy.children) {
			if (child instanceof HTMLButtonElement) {
				child.classList.add("command-button");
			}
		}
		nodes.push(...copy.children);
		slot.append(copy);
	}
	const buttons = sources.map((source) => {
		const button = document.createElement("button");
		button.type = "button";
		button.className = "command-button";
		button.textContent = source.dataset.contextAction ?? source.textContent;
		button.addEventListener("click", () => source.click(), { signal: lifetime.signal });
		slot.append(button);
		nodes.push(button);
		return button;
	});
	function refresh() {
		sources.forEach((source, i) => {
			const button = buttons[i];
			if (button) {
				button.disabled = source.matches(":disabled,[aria-disabled=true]");
			}
		});
	}
	const observer = new MutationObserver(refresh);
	for (const source of sources) {
		observer.observe(source, { attributes: true, attributeFilter: ["disabled", "aria-disabled"] });
	}
	refresh();
	return () => {
		lifetime.abort();
		observer.disconnect();
		for (const node of nodes) {
			node.remove();
		}
	};
}
