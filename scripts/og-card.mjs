// Renders public/og.jpg, the link-preview card for every page without its own image.
// Run after a build: npm run build && npm run og:card. It photographs the real home page so the
// card keeps the site's wallpaper, glass and fonts, then swaps the About window for large type.
// Headless Chromium is the engine that renders backdrop-filter, and it never takes focus.
import { chromium } from "@playwright/test";
import { preview } from "astro";

const width = 1200;
const height = 630;
const server = await preview({ server: { host: "127.0.0.1", port: 14332 }, logLevel: "error" });
const browser = await chromium.launch();
try {
	const page = await browser.newPage({ viewport: { width, height }, colorScheme: "light" });
	const cdp = await page.context().newCDPSession(page);
	await cdp.send("Emulation.setEmulatedMedia", {
		features: [{ name: "prefers-reduced-transparency", value: "no-preference" }],
	});
	await page.goto("http://127.0.0.1:14332/");
	await page.evaluate(() => document.fonts.ready);
	await page.waitForTimeout(2000);
	await page.evaluate(() => {
		const window = document.querySelector("[data-window]");
		const content = window.querySelector(".window-content");
		const name = content.querySelector("h1").cloneNode(true);
		const role = content.querySelector(".about-job").cloneNode(true);
		const portrait = content.querySelector(".about-portrait");
		const link = document.querySelector(".wordmark");
		const wordmark = document.createElement("span");
		for (const { name, value } of link.attributes) {
			if (name !== "href") {
				wordmark.setAttribute(name, value);
			}
		}
		wordmark.innerHTML = link.innerHTML;
		name.textContent = "Juan Camilo Ospina";
		role.textContent = "Dad, software engineer, home baker, gamer.";
		const copy = document.createElement("div");
		copy.className = "og-copy";
		copy.append(wordmark, name, role);
		const card = document.createElement("div");
		card.className = "about-copy og-card";
		card.append(copy, portrait);
		content.replaceChildren(card);
	});
	await page.addStyleTag({
		content: `
			.world-bar, .desktop-dock, #tasks, [data-window] > header, [data-resize] { visibility: hidden !important; }
			[data-window] {
				position: fixed !important; inset: 56px 64px !important;
				width: auto !important; height: auto !important; transform: none !important;
			}
			[data-window] .window-content { position: absolute; inset: 14px; overflow: hidden; }
			.og-card { display: flex; align-items: center; gap: 48px; height: 100%; padding: 0 56px 0 64px; }
			.og-copy { flex: 1; display: grid; gap: 20px; }
			.og-copy .wordmark { font-size: 44px !important; justify-self: start; }
			.og-copy h1 { font-size: 76px !important; line-height: 1.02; margin: 0; }
			.og-copy .about-job { font-size: 30px !important; line-height: 1.35; margin: 0; text-wrap: balance; }
			.og-card { padding: 0 64px !important; }
			.og-card .about-portrait { flex: none; float: none; margin: 0; --snap-width: 19rem; --snap-caption: 1.3rem; --tilt: 4deg; }
		`,
	});
	await page.waitForTimeout(300);
	await page.screenshot({ path: "public/og.jpg", type: "jpeg", quality: 86 });
} finally {
	await browser.close();
	await server.stop();
}
console.log(`Wrote public/og.jpg (${width}x${height}).`);
