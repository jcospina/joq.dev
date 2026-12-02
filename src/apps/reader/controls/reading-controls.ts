import { bindSingleSelect } from "../../../components/controls/single-select";
import { query } from "../../../site/dom";
import type { ToolbarHost } from "../../types";
import { bindFlyout } from "./flyout";
import { pagePreferences } from "./page-preferences";

function bindSize(reader: HTMLElement, sizes: HTMLElement, signal: AbortSignal) {
	const text = query(".article-document", reader);
	for (const radio of sizes.querySelectorAll<HTMLInputElement>("input")) {
		radio.name = `${reader.id}-size`;
		radio.checked = radio.value === text.dataset.typography;
	}
	const select = bindSingleSelect(sizes, signal, (option) => {
		text.dataset.typography = query<HTMLInputElement>("input", option).value;
	});
	select(sizes.querySelector<HTMLElement>("[data-choice-option]:has(:checked)") ?? undefined);
}

export function bindReadingControls(reader: HTMLElement, signal: AbortSignal) {
	const corner = query(".reader-corner", reader);
	const commands = query(".page-commands", corner);
	const tones = query(".direct-tools", commands);
	const key = query(".page-key", commands);
	const sheet = query(".page-sheet", reader);
	const sizes = query(".type-choices", sheet);
	const contents = reader.querySelector<HTMLElement>(
		".article-opening:has(.article-hero) [data-contents]",
	);
	const byline = contents?.parentElement;
	// On a cover the mobile corner holds Contents beside Aa, a pair of icons; desktop keeps the byline.
	function pairContents(paired: boolean) {
		if (contents && paired) {
			commands.prepend(contents);
		} else if (contents) {
			byline?.append(contents);
		}
	}
	sheet.id = `${reader.id}-page-settings`;
	key.setAttribute("aria-controls", sheet.id);
	bindFlyout(key, sheet, signal);
	pagePreferences(reader, commands, tones, signal);
	bindSize(reader, sizes, signal);
	function closeSheet() {
		if (sheet.matches(":popover-open")) {
			sheet.hidePopover();
		}
	}
	// The mobile shell exposes the article trigger. Desktop supplies the toolbar on activation.
	sizes.before(tones);
	key.hidden = false;
	corner.hidden = false;
	pairContents(true);
	const visibility = new IntersectionObserver(
		([entry]) => {
			if (!entry?.isIntersecting && !corner.hidden && sheet.matches(":popover-open")) {
				sheet.hidePopover();
			}
		},
		{ rootMargin: "-60px 0px 0px" },
	);
	visibility.observe(key);
	signal.addEventListener("abort", () => {
		visibility.disconnect();
		pairContents(false);
		corner.append(commands);
		commands.prepend(tones);
		sheet.append(sizes);
		corner.hidden = true;
	});
	return function mountToolbar(host: ToolbarHost) {
		function placeSizes() {
			closeSheet();
			const inSheet = host.narrow.matches;
			(inSheet ? sheet : commands).append(sizes);
			key.hidden = !inSheet;
		}
		corner.hidden = true;
		pairContents(false);
		commands.prepend(tones);
		host.slot.append(commands);
		placeSizes();
		host.narrow.addEventListener("change", placeSizes);
		return () => {
			host.narrow.removeEventListener("change", placeSizes);
			closeSheet();
			corner.append(commands);
		};
	};
}
