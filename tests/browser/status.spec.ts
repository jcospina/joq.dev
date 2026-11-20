import { expect, test } from "@playwright/test";

const missingPath = "/blog/page-that-does-not-exist/?from=old-link";

test("an HTTP 404 opens a desktop window and participates in window history", async ({ page }) => {
	const response = await page.goto(missingPath);
	expect(response?.status()).toBe(404);
	const statusWindow = page.getByRole("region", { name: "Page not found" });
	await expect(statusWindow.getByRole("heading", { level: 1 })).toHaveText("Page not found");
	await expect(statusWindow.getByRole("heading", { level: 1 })).toHaveCSS("font-family", /Sora/);
	await expect(statusWindow.locator("[data-code]")).toHaveCSS("font-family", /Sora/);
	await expect(page.getByRole("navigation", { name: "Dock" }).getByRole("button")).toHaveCount(2);
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");

	const maximize = statusWindow.getByRole("button", { name: "Maximize Page not found" });
	await maximize.click();
	await expect(statusWindow).toHaveClass(/maximized/);
	await expect(page).toHaveURL(missingPath);
	await maximize.click();

	await statusWindow.getByRole("link", { name: "Read the blog" }).click();
	await expect(page.getByRole("region", { name: "Blog" })).toBeVisible();
	await expect(page).toHaveURL("/blog/");
	await expect(statusWindow).toBeVisible();
	await expect(page.locator('meta[name="robots"]')).toHaveCount(0);

	await page.goBack();
	await expect(page).toHaveURL(missingPath);
	await expect(statusWindow).toBeVisible();
	await expect(page.getByRole("region", { name: "Blog" })).toHaveCount(0);

	await page.goForward();
	await expect(page).toHaveURL("/blog/");
	await page.reload();
	await expect(statusWindow).toBeVisible();
	const blog = page.getByRole("region", { name: "Blog" });
	await expect(blog).toBeVisible();
	await blog.locator("[data-drag]").focus();
	await page.keyboard.press("F6");
	await expect(statusWindow.locator("[data-drag]")).toBeFocused();
	await expect(page).toHaveURL("/status/404/");
	await statusWindow.getByRole("button", { name: "Close Page not found" }).click();
	await expect(statusWindow).toHaveCount(0);
	await expect(page).toHaveURL("/blog/");
});

test("both halves of the 404 share the heading’s light field", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto(missingPath);
	await expect(page.locator("html")).toHaveClass("desktop-ready");
	await page.getByRole("slider", { name: "Light to dark appearance" }).fill("50");

	const status = page.locator(".window-not-found");
	const slices = status.locator("[data-code] [data-lit-ink]");
	await expect(slices).toHaveText(["404", "404"]);
	for (const slice of await slices.all()) {
		await expect(slice).toHaveCSS(
			"background-image",
			/radial-gradient\(circle at .*rgb\(239, 189, 111\).*rgb\(40, 91, 141\)/,
		);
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
		const desktop = page.locator("#desktop");
		await expect(desktop.getByRole("heading", { name: "Page not found", level: 1 })).toBeVisible();
		await expect(desktop.getByRole("link", { name: "Read the blog" })).toBeInViewport();
		await desktop.getByRole("link", { name: "Return to the desktop" }).click();
		await expect(page).toHaveURL("/");
	});
});

test("an app load failure uses standard window controls and can retry", async ({ page }) => {
	await page.goto("/");
	await page.route("**/blog/", (route) => route.fulfill({ status: 503 }), { times: 1 });
	await page.getByRole("button", { name: "Open Blog" }).click();

	const failure = page.getByRole("region", { name: "Blog" }).and(page.locator("[data-load-error]"));
	await expect(failure.getByRole("heading", { level: 1 })).toHaveText("Couldn’t load this page");
	await expect(failure.getByRole("button", { name: "Maximize Blog" })).toBeVisible();
	await expect(failure.getByRole("link", { name: "Open as a page" })).toHaveAttribute(
		"href",
		"/blog/",
	);
	await expect(page.getByRole("region", { name: "About me" })).toBeVisible();

	await failure.getByRole("button", { name: "Retry" }).click();
	await expect(failure).toHaveCount(0);
	await expect(page.locator(".window-writing .writing-content")).toBeVisible();
	await expect(page).toHaveURL("/blog/");
});

test("the lab can recover a failed window with offline chrome", async ({ page, context }) => {
	await page.goto("/lab/");
	await page.route("**/blog/", (route) => route.fulfill({ status: 503 }), { times: 1 });
	await page.getByRole("button", { name: "Open Blog" }).click();
	const failure = page.locator("[data-load-error]");
	await expect(failure.getByRole("heading", { level: 1 })).toHaveText("Couldn’t load this page");
	await context.setOffline(true);
	const maximize = failure.locator("[data-maximize]");
	for (const icon of await failure.locator("[data-drag] .app-glyph").all()) {
		await expect(icon).toHaveCSS("mask-image", /url\("data:image\/svg\+xml/);
	}
	await maximize.click();
	await expect(maximize).toHaveAttribute("aria-pressed", "true");
	await expect(maximize.locator(".app-glyph").last()).toBeVisible();
	await context.setOffline(false);
	await failure.getByRole("button", { name: "Retry" }).click();
	await expect(page.locator(".window-writing .writing-content")).toBeVisible();
});
