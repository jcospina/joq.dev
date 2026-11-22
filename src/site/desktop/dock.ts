import type { createDesktop } from "../../lib/desktop/browser";
import { query } from "../dom";
import { dockGlassSlide } from "./appearance/design-config";

function glassSlide(signal: AbortSignal) {
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let selected: HTMLElement | undefined;
	let animations: Animation[] = [];
	function cancel() {
		for (const animation of animations) {
			animation.cancel();
		}
		animations = [];
	}
	reduced.addEventListener("change", cancel, { signal });
	signal.addEventListener("abort", cancel, { once: true });
	return (button: HTMLElement | undefined) => {
		if (button === selected) {
			return;
		}
		const previous = selected;
		selected = button;
		if (!previous || !button || reduced.matches) {
			cancel();
			return;
		}
		const from = query(".action-surface", previous);
		const to = query(".action-surface", button);
		// Measure the moving face before cancellation so a rapid reversal starts where it is.
		const offset = from.getBoundingClientRect().left - button.getBoundingClientRect().left;
		cancel();
		animations = [
			from.animate([{ opacity: 0 }, { opacity: 0 }], dockGlassSlide),
			to.animate(
				[
					{ transform: `translateX(${offset}px)`, opacity: 1 },
					{ transform: "none", opacity: 1 },
				],
				dockGlassSlide,
			),
		];
	};
}

export function mountDock(world: HTMLElement, desktop: ReturnType<typeof createDesktop>) {
	const abort = new AbortController();
	const { signal } = abort;
	const slideTo = glassSlide(signal);
	query(".dock-reveal", world).addEventListener(
		"click",
		() => query(".tide-dock .dock-app", world).focus({ preventScroll: true }),
		{ signal },
	);
	function sync() {
		const { windows, active } = desktop.getState();
		const activePath = windows.find((win) => win.id === active)?.path;
		const opened = new Set(windows.map((win) => win.path));
		let selected: HTMLElement | undefined;
		for (const button of world.querySelectorAll<HTMLElement>(".tide-dock .dock-app[data-open]")) {
			const path = button.dataset.open ?? "";
			const running = opened.has(path);
			if (path === activePath) {
				selected = button;
			}
			button.toggleAttribute("data-running", running);
			button.setAttribute("aria-current", String(path === activePath));
			button.setAttribute("aria-label", `${running ? "Focus" : "Open"} ${button.dataset.name}`);
		}
		slideTo(selected);
	}
	world.addEventListener("keydown", moveFocus, { signal });
	const observer = new MutationObserver(sync);
	observer.observe(query("#tasks", world), {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ["aria-pressed"],
	});
	sync();
	return () => {
		observer.disconnect();
		abort.abort();
	};
}

function moveFocus(event: KeyboardEvent) {
	const target =
		event.target instanceof Element ? event.target.closest<HTMLElement>(".dock-app") : null;
	const dock = target?.closest(".tide-dock");
	if (!dock || !target) {
		return;
	}
	const buttons = [...dock.querySelectorAll<HTMLElement>(".dock-app")];
	const index = buttons.indexOf(target);
	const moves: Record<string, number> = {
		ArrowRight: 1,
		ArrowDown: 1,
		ArrowLeft: -1,
		ArrowUp: -1,
		Home: -index,
		End: buttons.length - 1 - index,
	};
	const delta = moves[event.key];
	if (delta !== undefined) {
		event.preventDefault();
		buttons[(index + delta + buttons.length) % buttons.length]?.focus();
	}
}
