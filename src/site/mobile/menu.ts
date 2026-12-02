import { query } from "../dom";

/** Phones where the bar hands pages to the menu (Navigation.mobile.css, MobileMenu.mobile.css). */
const phone = "(width <= 480px)";
/** Outlasts --menu-exit, so the bar's closing handoff finishes before the hook is removed. */
const closingMs = 300;

/**
 * The phone menu: a disclosure button in the bar that drops a sheet of the pages the bar gave up.
 * A link, Escape, a tap outside, focus leaving the sheet, or history navigation closes it.
 */
export function mountMobileMenu(world: HTMLElement) {
	const trigger = query<HTMLButtonElement>(".mobile-menu-trigger", world);
	const menu = query("#mobile-menu", world);
	const sheet = query(".mobile-menu-sheet", menu);
	const controller = new AbortController();
	const { signal } = controller;
	let open = false;
	let settle = 0;
	const set = (next: boolean) => {
		if (next === open) {
			return;
		}
		open = next;
		window.clearTimeout(settle);
		menu.toggleAttribute("data-open", next);
		// While closing, the bar takes its glass back on the frame the sheet hides.
		menu.toggleAttribute("data-closing", !next);
		trigger.setAttribute("aria-expanded", String(next));
		if (!next) {
			settle = window.setTimeout(() => menu.removeAttribute("data-closing"), closingMs);
		}
	};
	const outside = (node: EventTarget | null) =>
		node instanceof Node && !(sheet.contains(node) || trigger.contains(node));

	trigger.addEventListener("click", () => set(!open), { signal });
	sheet.addEventListener(
		"click",
		(event) => {
			if (event.target instanceof Element && event.target.closest("a[href]")) {
				set(false);
			}
		},
		{ signal },
	);
	document.addEventListener(
		"keydown",
		(event) => {
			if (open && event.key === "Escape") {
				event.preventDefault();
				set(false);
				trigger.focus();
			}
		},
		{ signal },
	);
	document.addEventListener("pointerdown", (event) => outside(event.target) && set(false), {
		signal,
	});
	// Tapping plain text in the sheet hands focus to a container that holds it (the tabindex=-1
	// main); only focus that lands somewhere else has left the sheet.
	sheet.addEventListener(
		"focusout",
		(event) => {
			const next = event.relatedTarget;
			if (outside(next) && !(next instanceof Node && next.contains(sheet))) {
				set(false);
			}
		},
		{ signal },
	);
	window.addEventListener("popstate", () => set(false), { signal });
	matchMedia(phone).addEventListener("change", () => set(false), { signal });
	return () => {
		controller.abort();
		window.clearTimeout(settle);
		set(false);
		menu.removeAttribute("data-closing");
	};
}
