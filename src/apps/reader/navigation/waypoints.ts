import { query } from "../../../site/dom";
import { readingMinutes, wordsPerMinute } from "../article/reading-time";
import type { ReadingPosition } from "./contents";

interface Row {
	element: HTMLElement;
	// The untitled opening is section -1.
	section: number;
	read: string;
	said: string;
}

function duration(words: number) {
	const seconds = Math.ceil((words / wordsPerMinute) * 60);
	return seconds < 60 ? `${seconds} sec` : `${readingMinutes(words)} min`;
}
export function sectionProgress(section: number, position: ReadingPosition) {
	if (section === position.index) {
		return position.fraction;
	}
	return Number(section < position.index);
}
export function remainingWords(counts: number[], position: ReadingPosition) {
	return counts.reduce((sum, words, i) => sum + words * (1 - sectionProgress(i - 1, position)), 0);
}
const isCounts = (value: unknown): value is number[] =>
	Array.isArray(value) && value.every(Number.isFinite);

// Only changed values reach the DOM. Whole percents step a sub-100px rail under a pixel; rounding
// down saves 100% for a passed section, the state data-passed and "100% read" describe.
function paintRow(row: Row, position: ReadingPosition) {
	const fraction = sectionProgress(row.section, position);
	const read = `${Math.floor(fraction * 100)}%`;
	if (read === row.read) {
		return;
	}
	row.read = read;
	row.element.style.setProperty("--read", read);
	row.element.toggleAttribute("data-passed", fraction === 1);
	const said = `${Math.floor(fraction * 100)}% read`;
	if (row.section >= 0 && said !== row.said) {
		row.said = said;
		row.element.setAttribute("aria-description", said);
	}
}

export function bindWaypoints(reader: HTMLElement, signal: AbortSignal) {
	const scroll = query(".article-scroll", reader);
	const parsed: unknown = JSON.parse(query(".article-document", reader).dataset.wordCounts ?? "[]");
	const counts = isCounts(parsed) ? parsed : [];
	const lead = reader.querySelector<HTMLElement>(".article-outline .outline-lead");
	const links = [...reader.querySelectorAll<HTMLAnchorElement>(".article-outline a")];
	const rows: Row[] = links.map((element, section) => ({ element, section, read: "", said: "" }));
	if (lead) {
		rows.unshift({ element: lead, section: -1, read: "", said: "" });
	}

	const clock = document.createElement("small");
	clock.className = "waypoint-clock";
	reader.querySelector(".article-outline")?.append(clock);
	scroll.addEventListener(
		"reader-position",
		({ detail }) => {
			for (const row of rows) {
				paintRow(row, detail);
			}
			const left = `${duration(remainingWords(counts, detail))} left to read`;
			if (clock.textContent !== left) {
				clock.textContent = left;
			}
		},
		{ signal },
	);
	signal.addEventListener("abort", () => {
		for (const { element } of rows) {
			element.style.removeProperty("--read");
			element.removeAttribute("data-passed");
			element.removeAttribute("aria-description");
		}
		clock.remove();
	});
}
