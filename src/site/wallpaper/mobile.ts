/**
 * The wallpaper studio's full-screen mobile layout: a portrait preview of the live wallpaper on top
 * and a switcher showing one control group (Strands, Flow, Waves, Origins, Inks) at a time.
 *
 * One group means one draggable pad, so the studio splits into fixed rows that never scroll: the
 * pads capture pointer gestures, and a scrolling layout would fight them for the drag. This is shell
 * code because only the viewport tells a phone from a small desktop window: app code is
 * pane-responsive, and the studio window is below the pane breakpoint.
 */
import { query } from "../dom";
import { mobileViewport } from "../viewport";
import { drawToFit } from "./draw";
import { readWallpaper } from "./live";

function panelsOf(desk: HTMLElement): HTMLElement[] {
	const groups = [...desk.querySelectorAll<HTMLElement>(".atlas-group")];
	const ink = desk.querySelector<HTMLElement>(".ink-table");
	return ink ? [...groups, ink] : groups;
}

function labelOf(panel: HTMLElement, index: number): string {
	if (panel.classList.contains("ink-table")) {
		return "Inks";
	}
	return panel.getAttribute("aria-label") ?? `Group ${index + 1}`;
}

/** The portrait preview of the live wallpaper, redrawn whenever an edit changes it. */
function mountPreview(studio: HTMLElement, shared: HTMLCanvasElement): () => void {
	const view = document.createElement("div");
	view.className = "atlas-preview";
	view.setAttribute("data-wallpaper-ground", "");
	view.setAttribute("data-lit-scheme", "");
	view.setAttribute("aria-hidden", "true");
	const canvas = document.createElement("canvas");
	view.append(canvas);
	studio.prepend(view);

	let scheduled = 0;
	const paint = () => {
		scheduled = 0;
		if (canvas.clientWidth) {
			const { settings, inks } = readWallpaper(shared);
			drawToFit(canvas, settings, inks);
		}
	};
	const schedule = () => {
		scheduled ||= requestAnimationFrame(paint);
	};
	const observer = new ResizeObserver(schedule);
	observer.observe(view);
	shared.addEventListener("wallpaperchange", schedule);
	return () => {
		observer.disconnect();
		shared.removeEventListener("wallpaperchange", schedule);
		cancelAnimationFrame(scheduled);
		view.remove();
	};
}

/** A segmented switcher that shows one control group at a time; the rest stay hidden. */
function mountSwitcher(studio: HTMLElement, desk: HTMLElement): () => void {
	const panels = panelsOf(desk);
	const tabs = document.createElement("div");
	tabs.className = "atlas-tabs";
	tabs.setAttribute("role", "tablist");
	tabs.setAttribute("aria-label", "Control groups");
	let current = 0;
	const select = (index: number) => {
		current = index;
		panels.forEach((panel, i) => {
			panel.toggleAttribute("data-hidden", i !== index);
		});
		buttons.forEach((tab, i) => {
			tab.setAttribute("aria-selected", String(i === index));
			tab.tabIndex = i === index ? 0 : -1;
		});
	};
	const buttons = panels.map((panel, i) => {
		panel.setAttribute("data-panel", String(i));
		const tab = document.createElement("button");
		tab.type = "button";
		tab.className = "atlas-tab";
		tab.setAttribute("role", "tab");
		tab.textContent = labelOf(panel, i);
		tab.addEventListener("click", () => select(i));
		tabs.append(tab);
		return tab;
	});
	tabs.addEventListener("keydown", (event) => {
		const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
		if (step) {
			event.preventDefault();
			const next = (current + step + panels.length) % panels.length;
			select(next);
			buttons[next]?.focus();
		}
	});
	studio.insertBefore(tabs, desk);
	select(0);
	return () => {
		tabs.remove();
		for (const panel of panels) {
			panel.removeAttribute("data-panel");
			panel.removeAttribute("data-hidden");
		}
	};
}

/** Make each control group a lit glass surface, like the ink table, and repaint the field. */
function litGroups(desk: HTMLElement, world: HTMLElement | null): () => void {
	const groups = [...desk.querySelectorAll<HTMLElement>(".atlas-group")];
	for (const group of groups) {
		group.setAttribute("data-lit-scheme", "");
	}
	// The illumination controller recomputes its surfaces on this event (see illumination.ts).
	world?.dispatchEvent(new Event("illuminationchange"));
	return () => {
		for (const group of groups) {
			group.removeAttribute("data-lit-scheme");
		}
	};
}

export function mountWallpaperMobile(node: HTMLElement): () => void {
	const world = node.closest<HTMLElement>(".world");
	const shared = world?.querySelector<HTMLCanvasElement>("[data-default-wallpaper]") ?? null;
	if (!shared || !matchMedia(mobileViewport).matches) {
		return () => {};
	}
	const studio = query<HTMLElement>(".atlas-studio", node);
	const desk = query<HTMLElement>(".atlas-desk", node);
	const stopLit = litGroups(desk, world);
	const stopSwitcher = mountSwitcher(studio, desk);
	const stopPreview = mountPreview(studio, shared);
	return () => {
		stopSwitcher();
		stopPreview();
		stopLit();
	};
}
