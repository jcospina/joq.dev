import { satteri } from "@astrojs/markdown-satteri";
import { defineConfig } from "astro/config";
import { classicEndnotes } from "./src/site/publishing/endnotes.ts";

export default defineConfig({
	output: "static",
	// Cache shared app styles once across desktop routes.
	build: { inlineStylesheets: "never" },
	markdown: { processor: satteri({ hastPlugins: [classicEndnotes] }) },
});
