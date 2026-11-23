import { mobileViewport } from "../viewport";

function placeActions(actions: HTMLElement, host: HTMLElement) {
	if (actions.parentElement === host) {
		return;
	}
	const focused = document.activeElement;
	host.prepend(actions);
	if (focused instanceof HTMLElement && actions.contains(focused)) {
		focused.focus({ preventScroll: true });
	}
}

export function bindReaderWindowActions(node: HTMLElement, signal: AbortSignal) {
	const mobile = matchMedia(mobileViewport);
	const header = node.querySelector<HTMLElement>(":scope > [data-drag]");
	const actions = header?.querySelector<HTMLElement>(".window-actions");
	const zoom = actions?.querySelector<HTMLElement>("[data-maximize]");
	if (!header || !actions || !zoom) {
		return;
	}
	const sync = () => {
		const maximized = !mobile.matches && node.matches(".maximized:not([inert])");
		const headerFocused = document.activeElement === header;
		actions.toggleAttribute("data-lit-surface", maximized);
		placeActions(actions, maximized ? node : header);
		if (maximized && headerFocused) {
			zoom.focus({ preventScroll: true });
		}
		const label = `${maximized ? "Restore" : "Maximize"} ${node.dataset.title}`;
		zoom.setAttribute("aria-label", label);
		zoom.title = label;
	};
	document.addEventListener(
		"keydown",
		(event) => {
			if (
				event.key === "Escape" &&
				!event.defaultPrevented &&
				actions.parentElement === node &&
				node.matches(".active") &&
				!document.querySelector(":popover-open")
			) {
				zoom.click();
			}
		},
		{ signal },
	);
	const observer = new MutationObserver(sync);
	observer.observe(node, { attributes: true, attributeFilter: ["class", "inert"] });
	mobile.addEventListener("change", sync, { signal });
	signal.addEventListener("abort", () => {
		observer.disconnect();
		actions.removeAttribute("data-lit-surface");
		placeActions(actions, header);
	});
	sync();
}
