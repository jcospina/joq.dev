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
	let toolbar: ToolbarHost | undefined;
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
	function placeTones(inReader: boolean) {
		if (inReader) {
			sizes.before(tones);
		} else {
			commands.prepend(tones);
		}
	}
	function place() {
		const inReader = reader.dataset.spread === "compact";
		const sizeHost = inReader || toolbar?.narrow.matches ? sheet : commands;
		const host = !inReader && toolbar ? toolbar.slot : corner;
		if (
			commands.parentElement === host &&
			sizes.parentElement === sizeHost &&
			corner.hidden === !inReader
		) {
			return;
		}
		closeSheet();
		host.append(commands);
		sizeHost.append(sizes);
		placeTones(inReader);
		corner.hidden = !inReader;
		key.hidden = sizeHost === commands;
	}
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
		corner.append(commands);
		commands.prepend(tones);
		sheet.append(sizes);
		corner.hidden = true;
	});
	return {
		place,
		mountToolbar(host: ToolbarHost) {
			toolbar = host;
			host.narrow.addEventListener("change", place);
			place();
			return () => {
				host.narrow.removeEventListener("change", place);
				closeSheet();
				toolbar = undefined;
				place();
			};
		},
	};
}
