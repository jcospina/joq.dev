import { query } from "../../site/dom";

export const selectionSlide = { duration: 260, easing: "cubic-bezier(.22,.74,.22,1)" } as const;

function moveFocus(options: HTMLElement[], event: KeyboardEvent) {
	const active = document.activeElement;
	const index = active instanceof HTMLElement ? options.indexOf(active) : -1;
	if (index < 0) {
		return;
	}
	const moves: Record<string, number> = {
		ArrowRight: index + 1,
		ArrowDown: index + 1,
		ArrowLeft: index - 1,
		ArrowUp: index - 1,
		Home: 0,
		End: options.length - 1,
	};
	const next = moves[event.key];
	if (next === undefined) {
		return;
	}
	event.preventDefault();
	options[(next + options.length) % options.length]?.focus();
}

function slideFrom(from: DOMRect, face: HTMLElement) {
	const to = face.getBoundingClientRect();
	if (!to.width) {
		return;
	}
	return face.animate(
		[
			{
				transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`,
				width: `${from.width}px`,
				height: `${from.height}px`,
			},
			{ transform: "none", width: `${to.width}px`, height: `${to.height}px` },
		],
		selectionSlide,
	);
}

function paintSelection(options: HTMLElement[], state: string | undefined, selected?: HTMLElement) {
	for (const option of options) {
		if (state === "radio") {
			query<HTMLInputElement>("input", option).checked = option === selected;
		} else if (state === "aria-pressed" || state === "aria-current") {
			option.setAttribute(state, String(option === selected));
		}
	}
}

export function bindSingleSelect(
	group: HTMLElement,
	signal: AbortSignal,
	onSelect?: (option: HTMLElement) => void,
) {
	const state = group.dataset.selection;
	const options = [...group.querySelectorAll<HTMLElement>("[data-choice-option]")];
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let lastFace: HTMLElement | null | undefined;
	let slide: Animation | undefined;
	const cancel = () => slide?.cancel();
	reduced.addEventListener("change", cancel, { signal });
	signal.addEventListener("abort", cancel, { once: true });

	// Radio groups already provide native arrow-key selection.
	if (state !== "radio") {
		group.addEventListener("keydown", (event) => moveFocus(options, event), { signal });
	}

	function select(option?: HTMLElement) {
		const face = option?.querySelector<HTMLElement>("[data-choice-face]") ?? null;
		if (face === lastFace) {
			return;
		}
		// Capture the painted ring before labels reflow, including any interrupted slide.
		const from = reduced.matches ? undefined : lastFace?.getBoundingClientRect();
		cancel();
		lastFace = face;
		paintSelection(options, state, option);
		if (option) {
			onSelect?.(option);
		}
		if (from?.width && face) {
			slide = slideFrom(from, face);
		}
	}
	if (state !== "aria-current") {
		group.addEventListener(
			state === "radio" ? "change" : "click",
			(event) => {
				const option =
					event.target instanceof Element
						? event.target.closest<HTMLElement>("[data-choice-option]")
						: null;
				if (option) {
					select(option);
				}
			},
			{ signal },
		);
	}
	return select;
}
