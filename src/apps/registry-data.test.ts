import { expect, test } from "vitest";
import { discoverApps } from "./discover";
import { readAppRegistry } from "./registry-data";

const app = {
	id: "weather",
	path: "/weather/",
	title: "Weather",
	description: "Forecast",
	icon: "sun",
	view: "weather",
};
const read = (entry: object) => () => readAppRegistry(JSON.stringify([entry]));

test("rejects an entry without a view or that breaks a resource rule", () => {
	const { view: _, ...withoutView } = app;
	expect(read(withoutView)).toThrow("Invalid application registry");
	expect(read({ ...app, kind: "widget" })).toThrow("Invalid application registry");
});

test("reads back the registry discovery serializes into the page", async () => {
	const { view: _, ...resource } = app;
	const apps = await discoverApps(
		{
			"./weather/app.ts": {
				resources: [
					{ ...resource, description: "Rain </script> soon", kind: "status", launcher: true },
					{ ...resource, id: "radar", path: "/radar/", experiment: true, desktopOnly: true },
				],
			},
		},
		["./weather/View.astro"],
	);
	// Matches the escaping DesktopLayout.astro applies to the #app-registry script.
	const serialized = JSON.stringify(apps).replace(/</g, "\\u003c");
	expect(readAppRegistry(serialized)).toEqual(apps);
});
