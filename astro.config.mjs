import { satteri } from "@astrojs/markdown-satteri";
import { defineConfig } from "astro/config";
import { classicEndnotes } from "./src/site/publishing/endnotes.mjs";

export default defineConfig({
	output: "static",
	// Cache shared app styles once across desktop routes.
	build: { inlineStylesheets: "never" },
	redirects: {
		"/lab/reading-light/": "/lab/",
		"/lab/wallpaper-studio/": "/lab/",
		"/lab/wallpaper/": "/lab/",
		"/lab/dock/": "/lab/",
		"/lab/dock/desktop/": "/lab/",
		"/lab/dock-window/": "/lab/",
	},
	markdown: { processor: satteri({ hastPlugins: [classicEndnotes] }) },
});
