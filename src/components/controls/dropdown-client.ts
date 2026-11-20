import "@ui-sdk/web/select";
import type { UiSelectElement } from "@ui-sdk/web/events";
import { query } from "../../lib/desktop/browser/dom";

export function connect(field: HTMLElement, signal: AbortSignal) {
	const label = query<HTMLLabelElement>("label", field);
	const native = query<HTMLSelectElement>("select", field);
	const fallback = query(".dropdown-native", field);
	const select = query<UiSelectElement>("ui-select", field);
	const trigger = query<HTMLButtonElement>(".dropdown-trigger", field);
	const list = query("ui-select-content", field);
	// The list stays in the popover layer for keyboard navigation and collision handling.
	// Give a downward-opening cut its own space in the pane as its contents resize.
	const pocket = new ResizeObserver(() => {
		field.style.setProperty("--pocket-height", `${list.offsetHeight}px`);
	});
	pocket.observe(list);
	signal.addEventListener("abort", () => pocket.disconnect(), { once: true });
	const error = field.querySelector<HTMLElement>(".dropdown-error");

	function syncValue() {
		const value = native.value || null;
		const invalid = Boolean(error && !value);
		if (select.value !== value) {
			select.value = value;
		}
		for (const control of [native, trigger]) {
			control.toggleAttribute("data-invalid", invalid);
			control.setAttribute("aria-invalid", String(invalid));
		}
		if (error) {
			error.hidden = !invalid;
		}
	}

	select.addEventListener(
		"valuechange",
		(event) => {
			const value = typeof event.detail.value === "string" ? event.detail.value : "";
			if (select.hidden || native.value === value) {
				return;
			}
			native.value = value;
			native.dispatchEvent(new Event("input", { bubbles: true }));
			native.dispatchEvent(new Event("change", { bubbles: true }));
		},
		{ signal },
	);
	native.addEventListener("change", syncValue, { signal });
	native.addEventListener(
		"invalid",
		(event) => {
			event.preventDefault();
			syncValue();
			trigger.focus();
		},
		{ signal },
	);
	native.form?.addEventListener("reset", () => queueMicrotask(syncValue), { signal });
	syncValue();
	select.hidden = false;
	fallback.hidden = true;
	label.htmlFor = trigger.id;
}
