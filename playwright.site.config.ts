import { defineConfig } from "@playwright/test";

export default defineConfig({
	testDir: "./tests/browser",
	forbidOnly: true,
	workers: 1,
	use: {
		browserName: "chromium",
		baseURL: "http://127.0.0.1:14323",
		viewport: { width: 1440, height: 900 },
		trace: "retain-on-failure",
	},
	webServer: {
		command: "vite preview --outDir dist --host 127.0.0.1 --port 14323 --strictPort",
		url: "http://127.0.0.1:14323",
		reuseExistingServer: false,
	},
});
