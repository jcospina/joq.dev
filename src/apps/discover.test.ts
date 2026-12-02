import { expect, test } from "vitest";
import { discoverApps } from "./discover";
import type { Resource } from "./types";

const resource = {
	id: "weather",
	path: "/weather/",
	title: "Weather",
	description: "Forecast",
	icon: "sun",
};
test("discovers static and generated resources without identity branches", async () => {
	const apps = await discoverApps(
		{
			"./weather/app.ts": { order: 2, resources: [resource] },
			"./reader/app.ts": {
				order: 1,
				resources: async () => [{ ...resource, id: "article", path: "/blog/article/" }],
			},
		},
		["./weather/View.astro", "./reader/View.astro"],
	);
	expect(apps.map(({ view }) => view)).toEqual(["reader", "weather"]);
});
test("rejects missing views, invalid metadata and duplicate resources", async () => {
	await expect(discoverApps({ "./weather/app.ts": { resources: [resource] } }, [])).rejects.toThrow(
		"missing View.astro",
	);
	await expect(
		discoverApps({ "./weather/app.ts": { resources: [{ ...resource, title: "" }] } }, [
			"./weather/View.astro",
		]),
	).rejects.toThrow("requires title");
	await expect(
		discoverApps({ "./weather/app.ts": { resources: [resource, resource] } }, [
			"./weather/View.astro",
		]),
	).rejects.toThrow("duplicate");
});

test("rejects publishing a resource as both an experiment and a launcher", async () => {
	await expect(
		discoverApps(
			{ "./weather/app.ts": { resources: [{ ...resource, launcher: true, experiment: true }] } },
			["./weather/View.astro"],
		),
	).rejects.toThrow("cannot be both an experiment and a launcher");
});

test.each([
	{ field: { launcher: "yes" }, problem: "launcher must be a boolean" },
	{ field: { desktopOnly: 1 }, problem: "desktopOnly must be a boolean" },
	{ field: { occludesWallpaper: "true" }, problem: "occludesWallpaper must be a boolean" },
	{ field: { kind: "widget" }, problem: "kind must be article or status" },
	{ field: { published: 2026 }, problem: "published must be a string" },
	{ field: { contentId: null }, problem: "contentId must be a string" },
])("rejects a module resource where $problem", async ({ field, problem }) => {
	// Modules arrive untyped from import.meta.glob, so a wrong field type is possible at build time.
	const loose: object = { ...resource, ...field };
	await expect(
		discoverApps({ "./weather/app.ts": { resources: [loose as Resource] } }, [
			"./weather/View.astro",
		]),
	).rejects.toThrow(`./weather/app.ts: ${problem}`);
});
