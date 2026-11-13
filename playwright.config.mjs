import { defineConfig } from "@playwright/test";

export default defineConfig({
	testDir: "./src/lib/desktop/browser",
	testMatch: "**/*.spec.mjs",
	forbidOnly: !!process.env.CI,
	workers: 1,
	use: {
		browserName: "chromium",
		baseURL: "http://127.0.0.1:14322",
		viewport: { width: 1440, height: 900 },
		trace: "retain-on-failure",
	},
	webServer: {
		command: "vite --config src/lib/desktop/browser/fixtures/vite.config.mjs",
		url: "http://127.0.0.1:14322",
		reuseExistingServer: false,
		timeout: 120000,
	},
});
