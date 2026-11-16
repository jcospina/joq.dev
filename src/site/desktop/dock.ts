import type { createDesktop } from "../../lib/desktop/browser";
import { clampRect } from "../../lib/desktop/core/model";
import type { AppDefinition } from "../apps/types";
import { query } from "../dom";
import { variants } from "./appearance/docks";

export function mountDock(
	world: HTMLElement,
	desktop: ReturnType<typeof createDesktop>,
	catalog: AppDefinition[],
) {
	const apps = catalog.filter((app) => app.launcher);
	const abort = new AbortController();
	const panel = query("#appearance-panel", world);
	const toggle = query("[data-appearance]", world);
	const apply = (id: string | null, persist = false) => {
		const variant = variants.find((v) => v.id === id) || variants[0];
		world.dataset.dock = variant.id;
		const area = query(".desktop", world);
		for (const win of desktop.getState().windows)
			if (win.rect)
				desktop.dispatch({
					type: "geometry",
					id: win.id,
					rect: clampRect(win.rect, area.clientWidth, area.clientHeight),
				});
		world.querySelectorAll<HTMLElement>("[data-variant]").forEach((b) => {
			b.setAttribute("aria-pressed", String(b.dataset.variant === variant.id));
		});
		query("[data-layout-title]", world).textContent = variant.tag;
		query("[data-layout-description]", world).textContent = variant.description;
		query("[data-layout-behavior]", world).textContent = variant.behavior;
		if (persist) {
			try {
				localStorage.setItem("joq-desktop-dock", variant.id);
			} catch {}
		}
	};
	let saved: string | null = null;
	try {
		saved = localStorage.getItem("joq-desktop-dock");
	} catch {}
	apply(new URLSearchParams(location.search).get("dock") ?? saved);
	const sync = () => {
		const state = desktop.getState();
		for (const app of apps) {
			const btn = query(`[data-app="${app.id}"]`, world);
			const win = state.windows.find((w) => w.path === app.path);
			const active = Boolean(win && win.id === state.active);
			btn.classList.toggle("is-open", Boolean(win));
			btn.classList.toggle("is-active", active);
			btn.classList.toggle("is-minimized", Boolean(win?.minimized));
			btn.setAttribute("aria-pressed", String(active));
			btn.setAttribute(
				"aria-label",
				`${active ? "Minimize" : win?.minimized ? "Restore" : win ? "Focus" : "Open"} ${app.title}`,
			);
			query(".dock-state", btn).textContent = active
				? "Active"
				: win?.minimized
					? "Minimized"
					: win
						? "Open"
						: "Not open";
			if (win) {
				btn.dataset.task = win.id;
				delete btn.dataset.open;
			} else {
				btn.dataset.open = app.path;
				delete btn.dataset.task;
			}
		}
		const active = state.windows.find((w) => w.id === state.active);
		query("[data-active-name]", world).textContent =
			apps.find((a) => a.path === active?.path)?.title || "Desktop";
		query("[data-open-count]", world).textContent = String(state.windows.length).padStart(2, "0");
	};
	const observer = new MutationObserver(sync);
	observer.observe(query(".tasks", world), {
		childList: true,
		subtree: true,
		attributes: true,
	});
	sync();
	const closeAppearance = () => {
		panel.hidden = true;
		toggle.setAttribute("aria-expanded", "false");
	};
	world.addEventListener(
		"click",
		(e) => {
			const btn = (e.target as Element).closest("button");
			if (!btn) return;
			if (btn.dataset.variant) apply(btn.dataset.variant, true);
			if (btn.hasAttribute("data-appearance")) {
				panel.hidden = !panel.hidden;
				toggle.setAttribute("aria-expanded", String(!panel.hidden));
			}
			if (btn.hasAttribute("data-close-appearance")) {
				closeAppearance();
				toggle.focus();
			}
			if (btn.closest(".menu-panel")) query<HTMLDetailsElement>(".view-menu", world).open = false;
		},
		{ signal: abort.signal },
	);
	world.addEventListener(
		"keydown",
		(e) => {
			if (e.key === "Escape") {
				const menu = query<HTMLDetailsElement>(".view-menu", world);
				if (menu.open) {
					menu.open = false;
					query("summary", menu).focus();
				}
				if (!panel.hidden) {
					closeAppearance();
					toggle.focus();
				}
			}
			if (
				(e.target as Element).closest(".tide-dock") &&
				["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)
			) {
				e.preventDefault();
				const buttons = [...world.querySelectorAll<HTMLElement>(".dock-app")];
				const target = (e.target as Element).closest<HTMLElement>(".dock-app");
				if (!target) return;
				const i = buttons.indexOf(target);
				const delta = ["ArrowRight", "ArrowDown"].includes(e.key) ? 1 : -1;
				buttons[(i + delta + buttons.length) % buttons.length].focus();
			}
		},
		{ signal: abort.signal },
	);
	const outside = (e: PointerEvent) => {
		if (!(e.target as Element).closest(".view-menu"))
			query<HTMLDetailsElement>(".view-menu", world).open = false;
	};
	document.addEventListener("pointerdown", outside, { signal: abort.signal });
	return () => {
		observer.disconnect();
		abort.abort();
	};
}
