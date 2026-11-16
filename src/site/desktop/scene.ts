import type { createDesktop } from "../../lib/desktop/browser";
import { query } from "../dom";

export function mountScene(world: HTMLElement, desktop: ReturnType<typeof createDesktop>) {
	const abort = new AbortController();
	let quietId: string | undefined;
	let quietActiveId: string | undefined;
	const quiet = query<HTMLButtonElement>("[data-quiet]", world);
	const guide = query("#guide", world);
	const guideToggle = query("#guide-toggle", world);
	const leaveQuiet = () => {
		world.classList.remove("quiet");
		quietActiveId = undefined;
		quiet.setAttribute("aria-pressed", "false");
		quiet.textContent = "Quiet mode";
		const id = quietId;
		quietId = undefined;
		if (id && desktop.getState().windows.some((win) => win.id === id && win.maximized))
			desktop.dispatch({ type: "maximize", id });
	};
	const sync = () => {
		const state = desktop.getState();
		quiet.disabled = !state.active;
		if (world.classList.contains("quiet") && state.active !== quietActiveId) leaveQuiet();
	};
	const observer = new MutationObserver(sync);
	observer.observe(query("#tasks", world), { childList: true, subtree: true, attributes: true });
	sync();
	world.addEventListener(
		"click",
		(event) => {
			const target = (event.target as Element).closest("button");
			if (!target) return;
			if (target === guideToggle) {
				guide.hidden = !guide.hidden;
				guideToggle.setAttribute("aria-expanded", String(!guide.hidden));
			}
			if (target.hasAttribute("data-quiet")) {
				if (world.classList.contains("quiet")) leaveQuiet();
				else {
					const state = desktop.getState();
					const active = state.windows.find((win) => win.id === state.active);
					if (!active) return;
					quietActiveId = active.id;
					quietId = active.maximized ? undefined : active.id;
					world.classList.add("quiet");
					quiet.setAttribute("aria-pressed", "true");
					quiet.textContent = "Leave quiet mode";
					if (quietId) desktop.dispatch({ type: "maximize", id: quietId });
				}
			}
			if (target.hasAttribute("data-reset")) {
				leaveQuiet();
				for (const win of desktop.getState().windows)
					desktop.dispatch({ type: "close", id: win.id });
				query<HTMLButtonElement>('[data-light-to="0"]', world).click();
				desktop.open("/about/");
				query("#desktop-status", world).textContent = "Scene reset. Your note is preserved.";
			}
		},
		{ signal: abort.signal },
	);
	world.addEventListener(
		"keydown",
		(event) => {
			if (event.key === "Escape" && !guide.hidden) {
				guide.hidden = true;
				guideToggle.setAttribute("aria-expanded", "false");
				query<HTMLDetailsElement>(".view-menu", world).open = true;
				guideToggle.focus();
			}
		},
		{ signal: abort.signal },
	);
	const clock = query<HTMLTimeElement>("#clock", world);
	const formatter = new Intl.DateTimeFormat("en-GB", {
		timeZone: "America/Bogota",
		hour: "2-digit",
		minute: "2-digit",
	});
	const tick = () => {
		const now = new Date();
		clock.textContent = `BOG ${formatter.format(now)}`;
		clock.dateTime = now.toISOString();
	};
	tick();
	const timer = window.setInterval(tick, 30_000);
	return () => {
		abort.abort();
		observer.disconnect();
		clearInterval(timer);
	};
}
