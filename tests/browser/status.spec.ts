import { expect, test } from "@playwright/test";
import { paintBoundaryThrough } from "./light";

const missingPath = "/blog/page-that-does-not-exist/?from=old-link";

test("an HTTP 404 opens a desktop window and participates in window history", async ({ page }) => {
	const response = await page.goto(missingPath);
	expect(response?.status()).toBe(404);
	const statusWindow = page.getByRole("region").and(page.locator(".window-not-found"));
	await expect(statusWindow.getByRole("heading", { level: 1 })).toHaveAccessibleName(/\S/);
	await expect(statusWindow.locator("[data-code]")).toHaveAttribute("data-code", "404");
	await expect(page.locator('.desktop-dock [data-open="/status/404/"]')).toHaveCount(0);
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");

	const maximize = statusWindow.locator("[data-maximize]");
	await maximize.click();
	await expect(statusWindow).toHaveClass(/maximized/);
	await expect(page).toHaveURL(`${missingPath}&full=true`);
	await maximize.click();
	await expect(page).toHaveURL(missingPath);

	await statusWindow.locator('a[href="/blog/"]').click();
	await expect(page.getByRole("region").and(page.locator(".window-writing"))).toBeVisible();
	await expect(page).toHaveURL("/blog/");
	await expect(statusWindow).toBeVisible();
	await expect(page.locator('meta[name="robots"]')).toHaveCount(0);

	await page.goBack();
	await expect(page).toHaveURL(missingPath);
	await expect(statusWindow).toBeVisible();
	await expect(page.getByRole("region").and(page.locator(".window-writing"))).toHaveCount(0);

	await page.goForward();
	await expect(page).toHaveURL("/blog/");
	await page.reload();
	await expect(statusWindow).toBeVisible();
	const blog = page.getByRole("region").and(page.locator(".window-writing"));
	await expect(blog).toBeVisible();
	await blog.locator("[data-drag]").focus();
	await page.keyboard.press("F6");
	await expect(statusWindow.locator("[data-drag]")).toBeFocused();
	await expect(page).toHaveURL("/status/404/");
	await statusWindow.locator("[data-close]").click();
	await expect(statusWindow).toHaveCount(0);
	await expect(page).toHaveURL("/blog/");
});

test("both halves of the 404 share the heading’s light field", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto(missingPath);
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	const status = page.locator(".window-not-found");
	const slices = status.locator("[data-code] [data-lit-ink]");
	await expect(slices).toHaveText(["404", "404"]);
	// Only text the boundary crosses keeps the light field, so park the boundary across the code.
	const code = await status.locator("[data-code]").boundingBox();
	if (!code) {
		throw new Error("Missing status code");
	}
	await paintBoundaryThrough(page, { x: code.x + code.width / 2, y: code.y + code.height / 2 });

	for (const slice of await slices.all()) {
		await expect(slice).toHaveCSS("background-image", /radial-gradient\(/);
	}
	const [top, bottom, heading] = await status
		.locator(":is([data-code], h1) [data-lit-ink]")
		.evaluateAll((parts) =>
			parts.map((part) => {
				const { left, top } = part.getBoundingClientRect();
				const style = getComputedStyle(part);
				return [
					Math.round(left + parseFloat(style.getPropertyValue("--lit-x"))),
					Math.round(top + parseFloat(style.getPropertyValue("--lit-y"))),
					style.getPropertyValue("--night-radius"),
				];
			}),
		);
	expect(top).toEqual(heading);
	expect(bottom).toEqual(heading);
});

test.describe("404 without JavaScript", () => {
	test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 640 } });

	test("the status and recovery links are available in the desktop", async ({ page }) => {
		const response = await page.goto(missingPath);
		expect(response?.status()).toBe(404);
		const desktop = page.locator("#desktop .window-not-found");
		await expect(desktop.getByRole("heading", { level: 1 })).toBeVisible();
		await expect(desktop.locator('a[href="/blog/"]')).toBeInViewport();
		await desktop.locator('a[href="/"]').click();
		await expect(page).toHaveURL("/");
	});
});

test("window templates arrive after the first page instead of in it", async ({ page }) => {
	const home = await (await page.request.get("/")).text();
	expect(home).not.toContain('id="window-template"');
	expect(home).not.toContain('id="window-error-template"');
	await page.goto("/");
	await expect(page.locator("html")).toHaveAttribute("data-window-templates", "ready");
});

test("a restored window that fails before the templates arrive still gets the styled error window", async ({
	page,
}) => {
	await page.goto("/");
	await page.locator('[data-app="experiments"]').click();
	await expect(page.locator('[data-window][data-title="Experiments"]')).toBeVisible();
	await page.route("**/experiments/", (route) => route.fulfill({ status: 503 }));
	await page.goto("/");
	const failure = page.locator("[data-load-error]");
	await expect(failure.getByRole("heading", { level: 1 })).toHaveAccessibleName(/\S/);
	await expect(failure.locator("[data-retry]")).toBeVisible();
});

test("an app load failure uses standard window controls and can retry", async ({ page }) => {
	await page.goto("/");
	await expect(page.locator("html")).toHaveAttribute("data-window-templates", "ready");
	await page.route("**/blog/", (route) => route.fulfill({ status: 503 }), { times: 1 });
	await page.locator('[data-app="blog"]').click();

	const failure = page.getByRole("region").and(page.locator("[data-load-error]"));
	await expect(failure.getByRole("heading", { level: 1 })).toHaveAccessibleName(/\S/);
	await expect(failure.locator("[data-maximize]")).toBeVisible();
	await expect(failure.getByRole("link")).toHaveAttribute("href", "/blog/");
	await expect(page.getByRole("region").and(page.locator(".window-about"))).toBeVisible();

	await failure.locator("[data-retry]").click();
	await expect(failure).toHaveCount(0);
	await expect(page.locator(".window-writing .writing-content")).toBeVisible();
	await expect(page).toHaveURL("/blog/");
});

test("an offline window retains its controls when maximized", async ({ page, context }) => {
	await page.goto("/");
	await expect(page.locator("html")).toHaveAttribute("data-window-templates", "ready");
	await page.route("**/blog/", (route) => route.fulfill({ status: 503 }), { times: 1 });
	await page.locator('[data-app="blog"]').click();
	const failure = page.locator("[data-load-error]");
	await expect(failure.getByRole("heading", { level: 1 })).toHaveAccessibleName(/\S/);
	await context.setOffline(true);
	const chrome = failure.locator("[data-drag]");
	const zoom = chrome.locator("[data-maximize]");
	for (const icon of await chrome.locator(".app-glyph").all()) {
		await expect(icon).toHaveCSS("mask-image", /url\("data:image\/svg\+xml/);
	}
	await zoom.click();
	await expect(failure.locator("[data-maximize]")).toHaveAttribute("aria-pressed", "true");
	// Full screen lifts the actions out of the header into the frame tab.
	await expect(
		failure.locator(":scope > .window-actions [data-maximize] .app-glyph").last(),
	).toBeVisible();
	await context.setOffline(false);
	await failure.locator("[data-retry]").click();
	await expect(page.locator(".window-writing .writing-content")).toBeVisible();
});
