import { satteri } from "@astrojs/markdown-satteri";
import { defineConfig } from "astro/config";
import { marginNotes } from "./src/site/publishing/margin-notes.mjs";

export default defineConfig({
	output: "static",
	redirects: {
		"/lab/reading-light/": "/lab/",
		"/lab/wallpaper/": "/lab/",
		"/lab/dock/": "/lab/",
		"/lab/dock/desktop/": "/lab/",
		"/lab/dock-window/": "/lab/",
	},
	markdown: { processor: satteri({ hastPlugins: [marginNotes] }) },
});
