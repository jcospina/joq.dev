export function namespace(node: HTMLElement, id: string, path: string, prefix: string) {
	const ids = new Map<string, string>();
	for (const el of [node, ...node.querySelectorAll<HTMLElement>("[id]")]) {
		if (el.id) {
			ids.set(el.id, `${prefix}-${id}-${el.id}`);
			el.id = `${prefix}-${id}-${el.id}`;
		}
	}
	for (const el of [node, ...node.querySelectorAll<HTMLElement>("*")]) {
		for (const attr of ["aria-labelledby", "aria-describedby", "for"]) {
			const value = el.getAttribute(attr);
			if (value)
				el.setAttribute(
					attr,
					value
						.split(" ")
						.map((v) => ids.get(v) ?? v)
						.join(" "),
				);
		}
		const href = el.getAttribute("href");
		if (href?.startsWith("#")) {
			el.dataset.fragment = href.slice(1);
			el.setAttribute("href", `${path}${href}`);
		}
	}
	node.dataset.instance = id;
	node.setAttribute("role", "region");
}
