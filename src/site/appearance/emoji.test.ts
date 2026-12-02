import { describe, expect, test } from "vitest";
import { fallbackEmojiPattern, isolateEmoji } from "./emoji";

function isolated(html: string) {
	const root = document.createElement("div");
	root.innerHTML = html;
	isolateEmoji(root);
	return root;
}

function emoji(root: Element) {
	return [...root.querySelectorAll("[data-lit-emoji]")].map((span) => span.textContent);
}

describe("isolateEmoji", () => {
	test("sets a flag apart inside a paragraph and keeps the text around it", () => {
		const root = isolated("<p>from Colombia 🇨🇴. For thirteen years</p>");
		expect(emoji(root)).toEqual(["🇨🇴"]);
		expect(root.querySelector("p")?.textContent).toBe("from Colombia 🇨🇴. For thirteen years");
	});

	test("keeps joined, toned and keycap emoji whole", () => {
		const root = isolated("<p>👩‍💻 at work, 👋🏽 hello, 1️⃣ first, 🎂 cake</p>");
		expect(emoji(root)).toEqual(["👩‍💻", "👋🏽", "1️⃣", "🎂"]);
	});

	test("still finds text-style symbols that ask for emoji presentation", () => {
		const root = isolated("<p>©️ and ❤️ and ☺️ beside © and ™</p>");
		expect(emoji(root)).toEqual(["©️", "❤️", "☺️"]);
	});

	test("leaves digits, # and text-style symbols alone", () => {
		const root = isolated("<p>13 years, #1, © 2026, ™ and *</p>");
		expect(emoji(root)).toEqual([]);
	});

	test("changes nothing on a second run", () => {
		const root = isolated("<p>Hola 🇨🇴</p>");
		isolateEmoji(root);
		expect(root.innerHTML).toBe('<p>Hola <span data-lit-emoji="">🇨🇴</span></p>');
	});

	test("skips form fields and screen-reader text", () => {
		const root = isolated('<textarea>🎂</textarea><span class="sr-only">🎂</span>');
		expect(emoji(root)).toEqual([]);
	});

	test("the fallback for browsers without the v flag finds the same common emoji", () => {
		const text = "🇨🇴 👩‍💻 👋🏽 1️⃣ 🎂 and 13, #1, © 2026";
		expect(text.match(fallbackEmojiPattern())).toEqual(["🇨🇴", "👩‍💻", "👋🏽", "1️⃣", "🎂"]);
	});
});
