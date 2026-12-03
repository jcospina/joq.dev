import { defineConfig } from "@playwright/test";

export default defineConfig({
	testDir: "./tests/browser",
	forbidOnly: true,
	// A CI runner has nothing else to do; locally, other work shares the cores.
	workers: process.env.CI ? "100%" : "50%",
	use: {
		browserName: "chromium",
		baseURL: "http://127.0.0.1:14323",
		viewport: { width: 1440, height: 900 },
		trace: "retain-on-failure",
	},
	webServer: {
		command: "npm run preview -- --host 127.0.0.1 --port 14323 --ignore-lock",
		url: "http://127.0.0.1:14323",
		reuseExistingServer: false,
	},
});
