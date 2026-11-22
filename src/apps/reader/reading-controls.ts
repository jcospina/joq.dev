import { query } from "../../site/dom";
import { mobileViewport } from "../../site/viewport";
import { bindFlyout } from "./flyout";
import { pagePreferences } from "./page-preferences";

function bindSize(reader: HTMLElement, sizes: HTMLElement, signal: AbortSignal) {
	const text = query(".article-document", reader);
	for (const radio of sizes.querySelectorAll<HTMLInputElement>("input")) {
		radio.name = `${reader.id}-size`;
		radio.checked = radio.value === text.dataset.typography;
		radio.addEventListener(
			"change",
			() => {
				text.dataset.typography = radio.value;
			},
			{ signal },
		);
	}
}

export function bindReadingControls(reader: HTMLElement, signal: AbortSignal) {
	const corner = query(".reader-corner", reader);
	const commands = query(".page-commands", corner);
	const tones = query(".direct-tools", commands);
	const key = query(".page-key", commands);
	const sheet = query(".page-sheet", reader);
	const sizes = query(".type-choices", sheet);
	const slot = query("[data-app-slot]");
	const mobile = matchMedia(mobileViewport);
	const compact = matchMedia("(max-width: 1050px)");
	sheet.id = `${reader.id}-page-settings`;
	key.setAttribute("aria-controls", sheet.id);
	bindFlyout(key, sheet, signal);
	pagePreferences(reader, commands, signal);
	bindSize(reader, sizes, signal);
	function closeSheet() {
		if (sheet.matches(":popover-open")) {
			sheet.hidePopover();
		}
	}
	function placeTones() {
		if (mobile.matches) {
			sizes.before(tones);
		} else {
			commands.prepend(tones);
		}
	}
	let previousHost: HTMLElement | undefined;
	let previousCompact: boolean | undefined;
	function place() {
		const inBar = !mobile.matches && reader.matches(".active:not([inert])");
		const host = inBar ? slot : corner;
		const sizeHost = compact.matches ? sheet : commands;
		if (host === previousHost && compact.matches === previousCompact) {
			return;
		}
		previousHost = host;
		previousCompact = compact.matches;
		closeSheet();
		host.append(commands);
		sizeHost.append(sizes);
		placeTones();
		corner.hidden = !mobile.matches;
		key.hidden = !compact.matches;
	}
	const focus = new MutationObserver(place);
	focus.observe(reader, { attributes: true, attributeFilter: ["class", "inert"] });
	compact.addEventListener("change", place, { signal });
	const visibility = new IntersectionObserver(
		([entry]) => {
			if (!entry?.isIntersecting && mobile.matches && sheet.matches(":popover-open")) {
				sheet.hidePopover();
			}
		},
		{ rootMargin: "-60px 0px 0px" },
	);
	visibility.observe(key);
	signal.addEventListener("abort", () => {
		focus.disconnect();
		visibility.disconnect();
		corner.append(commands);
		commands.prepend(tones);
		sheet.append(sizes);
		corner.hidden = true;
	});
	place();
}
