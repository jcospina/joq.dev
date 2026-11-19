export function namespace(node: HTMLElement, id: string, path: string, prefix: string) {
	const ids = new Map<string, string>();
	for (const el of [node, ...node.querySelectorAll<HTMLElement>("[id]")]) {
		if (el.id) {
			ids.set(el.id, `${prefix}-${id}-${el.id}`);
			el.id = `${prefix}-${id}-${el.id}`;
		}
	}
	for (const el of [node, ...node.querySelectorAll<HTMLElement>("*")]) {
		updateReferences(el, ids);
		const href = el.getAttribute("href");
		if (href?.startsWith("#")) {
			el.dataset.fragment = href.slice(1);
			el.setAttribute("href", `${path}${href}`);
		}
	}
	node.dataset.instance = id;
	node.setAttribute("role", "region");
}

function updateReferences(el: Element, ids: ReadonlyMap<string, string>) {
	for (const attr of ["aria-labelledby", "aria-describedby", "for"]) {
		const value = el.getAttribute(attr);
		if (value) {
			el.setAttribute(
				attr,
				value
					.split(" ")
					.map((v) => ids.get(v) ?? v)
					.join(" "),
			);
		}
	}
}

export function query<T extends HTMLElement = HTMLElement>(selector: string, scope: ParentNode): T {
	const result = scope.querySelector<T>(selector);
	if (!result) {
		throw new Error(`Missing desktop element: ${selector}`);
	}
	return result;
}
