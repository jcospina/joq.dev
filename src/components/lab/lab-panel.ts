import { query } from "../../site/dom";
import { bindSingleSelect } from "../controls/single-select";
import "./LabPanel.css";

const production = "production";

function read(key: string) {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function write(key: string, value: string) {
	try {
		localStorage.setItem(key, value);
	} catch {}
}

function editable(target: EventTarget | null) {
	return (
		target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")
	);
}

/** Alt+[ and Alt+] step through candidates without moving focus away from the target. */
function bindCycling(
	options: HTMLElement[],
	select: (option: HTMLElement) => void,
	signal: AbortSignal,
) {
	document.addEventListener(
		"keydown",
		(event) => {
			const step = { BracketLeft: -1, BracketRight: 1 }[event.code];
			if (!(event.altKey && step) || editable(event.target)) {
				return;
			}
			event.preventDefault();
			const index = options.findIndex((option) => option.getAttribute("aria-pressed") === "true");
			const next = options[(index + step + options.length) % options.length];
			if (next) {
				select(next);
			}
		},
		{ signal },
	);
}

function persistOpen(details: HTMLDetailsElement, key: string, signal: AbortSignal) {
	const saved = read(key);
	if (saved !== null) {
		details.open = saved === "true";
	}
	details.addEventListener("toggle", () => write(key, String(details.open)), { signal });
}

export function mountLab(world: HTMLElement) {
	const template = document.querySelector<HTMLTemplateElement>("#lab-template");
	const panel = template?.content.firstElementChild?.cloneNode(true);
	if (!(panel instanceof HTMLDetailsElement)) {
		return () => {};
	}
	const html = document.documentElement;
	const round = panel.dataset.labRound ?? "study";
	const attribute = `data-${round}`;
	const key = (name: string) => `joq.lab.${round}.${name}`;
	const controller = new AbortController();
	const { signal } = controller;
	world.append(panel);

	const group = query(".lab-studies", panel);
	const options = [...group.querySelectorAll<HTMLElement>("[data-study]")];
	const current = query("[data-lab-current]", panel);
	const specs = [...panel.querySelectorAll<HTMLElement>("[data-study-spec]")];
	const select = bindSingleSelect(group, signal, (option) => {
		const id = option.dataset.study ?? production;
		if (id === production) {
			html.removeAttribute(attribute);
		} else {
			html.setAttribute(attribute, id);
		}
		current.textContent = option.textContent?.trim() ?? id;
		for (const spec of specs) {
			spec.hidden = spec.dataset.studySpec !== id;
		}
		write(key("study"), id);
	});
	const saved = read(key("study"));
	const initial = options.find((option) => option.dataset.study === saved) ?? options[0];
	if (initial) {
		select(initial);
	}
	persistOpen(panel, key("open"), signal);
	persistOpen(query<HTMLDetailsElement>(".lab-spec", panel), key("spec"), signal);
	bindCycling(options, select, signal);
	return () => {
		controller.abort();
		html.removeAttribute(attribute);
		panel.remove();
	};
}
