/** Optional loader for servers that return complete HTML documents. */
export function createHTMLLoader(document: Document, fetcher: typeof fetch = fetch) {
	return async (app: { path: string }, signal: AbortSignal): Promise<HTMLElement> => {
		const response = await fetcher(app.path, { signal });
		if (!response.ok) {
			throw new Error("Page unavailable");
		}
		const window = document.defaultView;
		if (!window) {
			throw new Error("The document has no window");
		}
		const parsed = new window.DOMParser().parseFromString(await response.text(), "text/html");
		const node = parsed.querySelector<HTMLElement>("[data-window]");
		if (!node) {
			throw new Error("Missing window content");
		}
		return document.importNode(node, true);
	};
}
