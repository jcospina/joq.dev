import { query } from "../../site/dom";
import { fetchFragment } from "../../site/idle";
import { keepLabLinks } from "../../site/lab";
import { bindSingleSelect } from "../controls/single-select";
// The panel and its rounds bring their own styles, so pages without an open round never download them.
import labStyles from "./LabPanel.css?url";

const production = "production";
const panelPath = "/fragments/lab-panel/";
const sheets = [labStyles];

interface MountedRound {
	section: HTMLElement;
	options: HTMLElement[];
	select: (option: HTMLElement) => void;
	flags: string[];
}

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

/** Alt+[ and Alt+] step through the last-used round without moving focus away from the target. */
function bindCycling(current: () => MountedRound | undefined, signal: AbortSignal) {
	document.addEventListener(
		"keydown",
		(event) => {
			const step = { BracketLeft: -1, BracketRight: 1 }[event.code];
			const round = current();
			if (!(event.altKey && step && round) || editable(event.target)) {
				return;
			}
			event.preventDefault();
			const { options } = round;
			const index = options.findIndex((option) => option.getAttribute("aria-pressed") === "true");
			const next = options[(index + step + options.length) % options.length];
			if (next) {
				round.select(next);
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

function bindToggles(section: HTMLElement, attribute: string, signal: AbortSignal) {
	const html = document.documentElement;
	return [...section.querySelectorAll<HTMLInputElement>("[data-lab-toggle]")].map((input) => {
		const flag = `${attribute}-${input.dataset.labToggle}`;
		const key = `joq.lab.${flag.slice("data-".length)}`;
		input.checked = read(key) === "true";
		const apply = () => {
			html.toggleAttribute(flag, input.checked);
			write(key, String(input.checked));
		};
		apply();
		input.addEventListener("change", apply, { signal });
		return flag;
	});
}

function mountRound(section: HTMLDetailsElement, signal: AbortSignal, onUse: () => void) {
	const html = document.documentElement;
	const round = section.dataset.labRound ?? "study";
	const attribute = `data-${round}`;
	const key = (name: string) => `joq.lab.${round}.${name}`;
	const group = query(".lab-studies", section);
	const options = [...group.querySelectorAll<HTMLElement>("[data-study]")];
	const current = query("[data-lab-current]", section);
	const specs = [...section.querySelectorAll<HTMLElement>("[data-study-spec]")];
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
		onUse();
	});
	const saved = read(key("study"));
	const initial = options.find((option) => option.dataset.study === saved) ?? options[0];
	if (initial) {
		select(initial);
	}
	persistOpen(section, key("open"), signal);
	persistOpen(query<HTMLDetailsElement>(".lab-spec", section), key("spec"), signal);
	const flags = [attribute, ...bindToggles(section, attribute, signal)];
	return { section, options, select, flags } satisfies MountedRound;
}

/** Appends each round's lab-only markup to the production elements its candidates restyle. */
function placeFixtures(fragment: DocumentFragment, world: HTMLElement) {
	const templates = fragment.querySelectorAll<HTMLTemplateElement>("template[data-lab-fixture]");
	return [...templates].flatMap((template) =>
		[...world.querySelectorAll(template.dataset.labFixture ?? "")].flatMap((target) => {
			const copy = template.content.cloneNode(true);
			const nodes = [...copy.childNodes];
			target.append(copy);
			keepLabLinks(target);
			return nodes;
		}),
	);
}

/** The panel sits outside the page under review: pressing or focusing it closes nothing there. */
function keepReviewOpen(panel: HTMLElement, signal: AbortSignal) {
	panel.addEventListener("pointerdown", (event) => event.stopPropagation(), { signal });
	window.addEventListener(
		"focusout",
		(event) => {
			if (event.relatedTarget instanceof Node && panel.contains(event.relatedTarget)) {
				event.stopPropagation();
			}
		},
		{ capture: true, signal },
	);
}

export async function mountLab(world: HTMLElement, signal: AbortSignal) {
	const fragment = await fetchFragment(panelPath, document, signal).catch(() => undefined);
	const template = fragment?.querySelector<HTMLTemplateElement>("#lab-template");
	const panel = template?.content.firstElementChild?.cloneNode(true);
	if (signal.aborted || !fragment || !(panel instanceof HTMLDetailsElement)) {
		return;
	}
	revealWithStyles(panel);
	world.append(panel);
	keepReviewOpen(panel, signal);
	const fixtures = placeFixtures(fragment, world);

	let used: HTMLElement | undefined;
	const rounds = [...panel.querySelectorAll<HTMLDetailsElement>("[data-lab-round]")].map(
		(section) =>
			mountRound(section, signal, () => {
				used = section;
			}),
	);
	used = undefined;
	persistOpen(panel, "joq.lab.open", signal);
	bindCycling(() => rounds.find((round) => round.section === used) ?? rounds[0], signal);
	signal.addEventListener(
		"abort",
		() => {
			for (const flag of rounds.flatMap((round) => round.flags)) {
				document.documentElement.removeAttribute(flag);
			}
			for (const node of fixtures) {
				node.remove();
			}
			panel.remove();
		},
		{ once: true },
	);
}

/** Links the lab styles once and keeps the panel hidden until they apply. */
function revealWithStyles(panel: HTMLElement) {
	const missing = sheets.filter((href) => !document.querySelector(`link[href="${href}"]`));
	if (!missing.length) {
		return;
	}
	panel.style.visibility = "hidden";
	const loads = missing.map((href) => {
		const link = document.createElement("link");
		link.rel = "stylesheet";
		link.href = href;
		document.head.append(link);
		return new Promise((settle) => {
			link.addEventListener("load", settle, { once: true });
			link.addEventListener("error", settle, { once: true });
		});
	});
	void Promise.all(loads).then(() => panel.style.removeProperty("visibility"));
}
