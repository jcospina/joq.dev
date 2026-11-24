import { expect, test } from "vitest";
import { discoverApps } from "./discover";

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
