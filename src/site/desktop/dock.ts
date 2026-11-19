import type { createDesktop } from "../../lib/desktop/browser";
import { query } from "../dom";

export function mountDock(world: HTMLElement, desktop: ReturnType<typeof createDesktop>) {
	const abort = new AbortController();
	const { signal } = abort;
	let lastPath = "";
	let pointed: HTMLElement | null = null;
	let caption: HTMLElement | null = null;
	function showCaption() {
		const anchor = captionAnchor(pointed, caption);
		if (!anchor) {
			return;
		}
		const { bar, rect, name } = anchor;
		caption = query(".dock-caption", bar);
		caption.hidden = false;
		if (caption.textContent !== name) {
			caption.textContent = name;
		}
		const bounds = bar.getBoundingClientRect();
		const half = caption.offsetWidth / 2;
		caption.style.left = `${Math.max(half, Math.min(bounds.width - half, rect.left + rect.width / 2 - bounds.left))}px`;
	}
	function sync() {
		const { windows, active } = desktop.getState();
		const activePath = windows.find((win) => win.id === active)?.path;
		const opened = new Set(windows.map((win) => win.path));
		for (const bar of world.querySelectorAll(".tide-dock")) {
			lastPath = syncBar(bar, activePath, opened, lastPath);
		}
		showCaption();
	}
	function point(node: EventTarget | null) {
		pointed = buttonAt(node);
		showCaption();
	}
	world.addEventListener("pointerover", (e) => point(e.target), { signal });
	world.addEventListener("pointerout", (e) => point(e.relatedTarget), { signal });
	world.addEventListener("focusin", (e) => point(e.target), { signal });
	world.addEventListener("focusout", (e) => point(e.relatedTarget), { signal });
	world.addEventListener("scroll", showCaption, { capture: true, signal });
	bindSurfaces(world, signal);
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

function bindSurfaces(world: HTMLElement, signal: AbortSignal) {
	const choices = world.querySelectorAll<HTMLButtonElement>("[data-surface-choice]");
	function setSurface(value: string) {
		world.dataset.taskbarSurface = value;
		for (const button of choices) {
			button.setAttribute("aria-pressed", String(button.dataset.surfaceChoice === value));
		}
	}
	try {
		if (localStorage.getItem("joq-taskbar-surface") === "glass") {
			setSurface("glass");
		}
	} catch {}
	for (const button of choices) {
		button.addEventListener(
			"click",
			() => {
				const value = button.dataset.surfaceChoice ?? "current";
				setSurface(value);
				try {
					localStorage.setItem("joq-taskbar-surface", value);
				} catch {}
			},
			{ signal },
		);
	}
}

const buttonAt = (node: EventTarget | null) =>
	node instanceof Element ? node.closest<HTMLElement>(".dock-app") : null;

function moveFocus(event: KeyboardEvent) {
	const target = buttonAt(event.target);
	const bar = target?.closest(".tide-dock");
	if (!bar || !target) {
		return;
	}
	const buttons = [...bar.querySelectorAll<HTMLElement>(".dock-app")];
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

function captionAnchor(pointed: HTMLElement | null, caption: HTMLElement | null) {
	if (caption) {
		caption.hidden = true;
	}
	const bar = pointed?.closest<HTMLElement>(".tide-dock");
	if (!pointed || !bar || pointed.hasAttribute("data-named")) {
		return;
	}
	const track = query(".dock-destinations", bar).getBoundingClientRect();
	const rect = pointed.getBoundingClientRect();
	if (rect.right > track.left && rect.left < track.right) {
		return { bar, rect, name: pointed.dataset.name ?? "" };
	}
	return undefined;
}

function updateButton(
	button: HTMLElement,
	state: { running: boolean; named: boolean; focused: boolean },
) {
	button.toggleAttribute("data-named", state.named);
	button.toggleAttribute("data-running", state.running);
	button.setAttribute("aria-current", String(state.focused));
	button.setAttribute("aria-label", `${state.running ? "Focus" : "Open"} ${button.dataset.name}`);
}

function syncBar(
	bar: Element,
	activePath: string | undefined,
	opened: ReadonlySet<string>,
	lastPath: string,
) {
	const buttons = [...bar.querySelectorAll<HTMLElement>(".dock-app[data-open]")];
	const focused = buttons.find((button) => button.dataset.open === activePath);
	const named = focused ?? buttons.find((button) => button.dataset.open === lastPath) ?? buttons[0];
	for (const button of buttons) {
		updateButton(button, {
			running: opened.has(button.dataset.open ?? ""),
			named: button === named,
			focused: button === focused,
		});
	}
	return focused ? (activePath ?? lastPath) : lastPath;
}
