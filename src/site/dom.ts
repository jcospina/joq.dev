/** Required site hooks fail early with an actionable error. */
export function query<T extends HTMLElement = HTMLElement>(
	selector: string,
	root: ParentNode = document,
): T {
	const node = root.querySelector<T>(selector);
	if (!node) {
		throw new Error(`Missing site element: ${selector}`);
	}
	return node;
}
