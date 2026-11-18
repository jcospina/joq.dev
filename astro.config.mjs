import { satteri } from "@astrojs/markdown-satteri";
import { defineConfig } from "astro/config";
import { marginNotes } from "./src/site/publishing/margin-notes.mjs";

export default defineConfig({
	output: "static",
	redirects: { "/lab/afterglow/": "/specimen/", "/lab/wallpaper/": "/lab/" },
	markdown: { processor: satteri({ hastPlugins: [marginNotes] }) },
});
