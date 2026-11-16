import { satteri } from "@astrojs/markdown-satteri";
import { defineConfig } from "astro/config";
import { marginNotes } from "./src/site/publishing/margin-notes.mjs";

export default defineConfig({
	output: "static",
	markdown: { processor: satteri({ hastPlugins: [marginNotes] }) },
});
