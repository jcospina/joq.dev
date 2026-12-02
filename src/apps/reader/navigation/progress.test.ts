import { expect, test } from "vitest";
import { query } from "../../../site/dom";
import { readingPosition } from "./contents";
import { bindWaypoints, remainingWords, sectionProgress } from "./waypoints";

const sections = { inset: 81, starts: [1000, 2000, 3000], end: 4000 };
const at = (top: number) => readingPosition(sections, { top, viewport: 600, height: 5000 });

test("the untitled opening starts empty and fills as soon as the article scrolls", () => {
	expect(at(0)).toEqual({ index: -1, fraction: 0 });
	expect(at(459).index).toBe(-1);
	expect(at(459).fraction).toBeCloseTo(0.5, 2);
	expect(at(919)).toEqual({ index: 0, fraction: 0 });
});

test("a section fills from its heading to the next and the last one finishes at the end", () => {
	expect(at(1419)).toEqual({ index: 0, fraction: 0.5 });
	expect(at(1919)).toEqual({ index: 1, fraction: 0 });
	expect(at(4400)).toEqual({ index: 2, fraction: 1 });
});

test("an article that opens on a heading has no opening to fill", () => {
	const position = readingPosition(
		{ inset: 81, starts: [40, 2000], end: 3000 },
		{ top: 0, viewport: 600, height: 5000 },
	);
	expect(position.index).toBe(0);
});

test("the clock counts the unread part of the opening and every later section", () => {
	const counts = [100, 200, 300];
	expect(sectionProgress(-1, { index: 0, fraction: 0.25 })).toBe(1);
	expect(sectionProgress(1, { index: 0, fraction: 0.25 })).toBe(0);
	expect(remainingWords(counts, { index: -1, fraction: 0 })).toBe(600);
	expect(remainingWords(counts, { index: -1, fraction: 0.5 })).toBe(550);
	expect(remainingWords(counts, { index: 0, fraction: 0.25 })).toBe(450);
	expect(remainingWords(counts, { index: 1, fraction: 1 })).toBe(0);
});

test("a row reads as passed only once its section is finished", () => {
	document.body.innerHTML = `<div class="reader">
		<div class="article-scroll"><div class="article-document" data-word-counts="[10,20,30]"></div></div>
		<nav class="article-outline"><div class="outline-lead"></div><a href="#a">A</a><a href="#b">B</a></nav>
	</div>`;
	const reader = query(".reader");
	const abort = new AbortController();
	bindWaypoints(reader, abort.signal);
	const row = query(".article-outline a", reader);
	const at = (fraction: number) =>
		query(".article-scroll", reader).dispatchEvent(
			new CustomEvent("reader-position", { detail: { index: 0, fraction } }),
		);
	at(0.996);
	expect(row.style.getPropertyValue("--read")).toBe("99%");
	expect(row.hasAttribute("data-passed")).toBe(false);
	at(1);
	expect(row.style.getPropertyValue("--read")).toBe("100%");
	expect(row.hasAttribute("data-passed")).toBe(true);
	expect(row.getAttribute("aria-description")).toBe("100% read");
	abort.abort();
});
