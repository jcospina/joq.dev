// Native popovers escape the clipped glass pane and handle Escape and light dismissal.
export function bindFlyout(button: HTMLElement, panel: HTMLElement, signal: AbortSignal) {
	function place() {
		if (!panel.matches(":popover-open")) {
			return;
		}
		const box = button.getBoundingClientRect();
		const width = panel.offsetWidth;
		const height = panel.offsetHeight;
		const left = Math.max(8, Math.min(box.right - width, innerWidth - width - 8));
		const below = box.bottom + 5;
		const top = below + height <= innerHeight - 8 ? below : Math.max(8, box.top - height - 5);
		panel.style.setProperty("--flyout-left", `${left}px`);
		panel.style.setProperty("--flyout-top", `${top}px`);
	}
	button.addEventListener(
		"click",
		() => {
			if (!panel.popover) {
				return;
			}
			panel.togglePopover({ source: button });
			place();
		},
		{ signal },
	);
	panel.addEventListener(
		"toggle",
		() => {
			button.setAttribute("aria-expanded", String(panel.matches(":popover-open")));
			place();
		},
		{ signal },
	);
	window.addEventListener("resize", place, { signal });
	document.addEventListener("scroll", place, { signal, capture: true, passive: true });
}
