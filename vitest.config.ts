import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		exclude: ["**/node_modules/**", "**/dist/**", "**/*.spec.mjs", "**/*.spec.ts"],
		environment: "jsdom",
		globals: true,
	},
});
