export function pagePreferences(reader: HTMLElement, commands: HTMLElement, signal: AbortSignal) {
	const chips = [...commands.querySelectorAll<HTMLButtonElement>("[data-quick-tone]")];
	let tone = reader.dataset.tone ?? "paper";

	function paint() {
		reader.dataset.tone = tone;
		commands.dataset.ink = tone;
		for (const chip of chips) {
			chip.setAttribute("aria-pressed", String(chip.dataset.quickTone === tone));
		}
	}
	for (const chip of chips) {
		chip.addEventListener(
			"click",
			() => {
				tone = chip.dataset.quickTone ?? "paper";
				paint();
			},
			{ signal },
		);
	}
	paint();
}
