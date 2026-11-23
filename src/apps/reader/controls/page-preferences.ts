import { bindSingleSelect } from "../../../components/controls/single-select";

export function pagePreferences(
	reader: HTMLElement,
	commands: HTMLElement,
	tones: HTMLElement,
	signal: AbortSignal,
) {
	const select = bindSingleSelect(tones, signal, (chip) => {
		const tone = chip.dataset.quickTone ?? "paper";
		reader.dataset.tone = tone;
		commands.dataset.ink = tone;
	});
	const chips = [...tones.querySelectorAll<HTMLElement>("[data-quick-tone]")];
	select(chips.find((chip) => chip.dataset.quickTone === reader.dataset.tone) ?? chips[0]);
}
