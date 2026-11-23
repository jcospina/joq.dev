/** Carry the review mode through ordinary links, including links opened in a new tab. */
export function keepLabLinks(root: ParentNode) {
	if (!document.documentElement.hasAttribute("data-lab")) {
		return;
	}
	for (const link of root.querySelectorAll<HTMLAnchorElement>(
		'a[href]:not([download], [href^="#"])',
	)) {
		if (link.origin !== location.origin || link.protocol !== location.protocol) {
			continue;
		}
		const url = new URL(link.href);
		if (!url.searchParams.has("lab")) {
			url.searchParams.set("lab", "true");
			link.href = url.href;
		}
	}
}
