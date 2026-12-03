import { satteri } from "@astrojs/markdown-satteri";
import { defineConfig, fontProviders } from "astro/config";
import { rootTokens } from "./src/site/appearance/root-tokens-plugin.ts";
import { desktopShellPreload } from "./src/site/desktop/shell-preload.ts";
import { attachFootnoteRefs } from "./src/site/publishing/footnote-refs.ts";
import { inlineFootnotes } from "./src/site/publishing/inline-footnotes.ts";

// Fonts download at build time and are served from this site, so first paint never waits on another
// origin; metric-matched local fallbacks keep the swap from moving text.
const google = fontProviders.google();
// Latin covers English and Spanish. Every face is declared inline on each page, so other scripts
// fall back to system fonts rather than add declarations every page carries.
const subsets = ["latin"];

export default defineConfig({
	output: "static",
	// Cache shared app styles once across desktop routes.
	build: { inlineStylesheets: "never" },
	markdown: {
		processor: satteri({
			mdastPlugins: [inlineFootnotes, attachFootnoteRefs],
			// The text presentation selector stops iOS from drawing the back arrow as an emoji.
			features: { gfm: { footnotes: { backContent: "↩\uFE0E" } } },
		}),
	},
	vite: { plugins: [desktopShellPreload(), rootTokens()] },
	fonts: [
		{
			provider: google,
			name: "Open Sans",
			cssVariable: "--font-open-sans",
			weights: ["400 700"],
			styles: ["normal", "italic"],
			subsets,
			display: "swap",
			fallbacks: ["system-ui", "sans-serif"],
		},
		{
			provider: google,
			name: "Sora",
			cssVariable: "--font-sora",
			weights: ["400 700"],
			styles: ["normal"],
			subsets,
			display: "swap",
			fallbacks: ["system-ui", "sans-serif"],
		},
		{
			provider: google,
			name: "DM Mono",
			cssVariable: "--font-dm-mono",
			weights: [400, 500],
			styles: ["normal"],
			subsets,
			display: "swap",
			fallbacks: ["ui-monospace", "monospace"],
		},
		{
			provider: google,
			name: "Caveat",
			cssVariable: "--font-caveat",
			// The signature and photo captions are semibold only.
			weights: [600],
			styles: ["normal"],
			subsets,
			display: "swap",
			fallbacks: ["Bradley Hand", "Segoe Print", "cursive"],
		},
	],
});
