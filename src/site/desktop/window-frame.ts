import { mobileViewport } from "../viewport";

export const fullScreenParam = "full";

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

/**
 * Full screen lifts a maximized window's actions into a glass tab below the topbar (styles in
 * Window.desktop.css). Escape restores it unless a popover takes the key; mobile never maximizes.
 */
export function mountWindowFrame(node: HTMLElement) {
	const mobile = matchMedia(mobileViewport);
	const header = node.querySelector<HTMLElement>(":scope > [data-drag]");
	const actions = header?.querySelector<HTMLElement>(".window-actions");
	const zoom = actions?.querySelector<HTMLElement>("[data-maximize]");
	if (!header || !actions || !zoom) {
		return () => {};
	}
	const controller = new AbortController();
	const { signal } = controller;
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
				// Escape belongs to an open popover or modal dialog first.
				!document.querySelector(":popover-open, dialog:modal")
			) {
				zoom.click();
			}
		},
		{ signal },
	);
	const observer = new MutationObserver(sync);
	observer.observe(node, { attributes: true, attributeFilter: ["class", "inert"] });
	mobile.addEventListener("change", sync, { signal });
	sync();
	return () => {
		controller.abort();
		observer.disconnect();
		actions.removeAttribute("data-lit-surface");
		placeActions(actions, header);
	};
}
