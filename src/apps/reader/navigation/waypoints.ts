import { query } from "../../../site/dom";
import { readingMinutes, wordsPerMinute } from "../article/reading-time";
import type { ReadingPosition } from "./contents";

function duration(words: number) {
	const seconds = Math.ceil((words / wordsPerMinute) * 60);
	return seconds < 60 ? `${seconds} sec` : `${readingMinutes(words)} min`;
}
function rowProgress(index: number, position: ReadingPosition) {
	if (index === position.index) {
		return position.fraction;
	}
	return Number(index < position.index);
}
function remainingWords(counts: number[], position: ReadingPosition) {
	return counts.reduce((sum, words, i) => sum + words * (1 - rowProgress(i - 1, position)), 0);
}
export function bindWaypoints(reader: HTMLElement, signal: AbortSignal) {
	const scroll = query(".article-scroll", reader);
	const counts: number[] = JSON.parse(
		query(".article-document", reader).dataset.wordCounts ?? "[]",
	);
	const links = [...reader.querySelectorAll<HTMLAnchorElement>(".article-outline a")];

	const clock = document.createElement("small");
	clock.className = "waypoint-clock";
	reader.querySelector(".article-outline")?.append(clock);
	scroll.addEventListener(
		"reader-position",
		(event) => {
			const pos: ReadingPosition = (event as CustomEvent<ReadingPosition>).detail;
			for (const [index, link] of links.entries()) {
				const fraction = rowProgress(index, pos);
				const percent = fraction * 100;
				link.style.setProperty("--read", `${percent}%`);
				link.toggleAttribute("data-passed", fraction === 1);
				link.setAttribute("aria-description", `${Math.floor(percent)}% read`);
			}
			clock.textContent = `${duration(remainingWords(counts, pos))} left to read`;
		},
		{ signal },
	);
	function reset() {
		for (const link of links) {
			link.style.removeProperty("--read");
			link.removeAttribute("data-passed");
			link.removeAttribute("aria-description");
		}
		scroll.removeAttribute("data-measure-sections");
	}
	signal.addEventListener("abort", () => {
		reset();
		clock.remove();
	});
	scroll.setAttribute("data-measure-sections", "");
	scroll.dispatchEvent(new Event("scroll"));
}
