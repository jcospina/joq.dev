import { expect, test } from "vitest";
import { discoverApps } from "./discover";

const resource = {
	id: "weather",
	path: "/weather/",
	title: "Weather",
	description: "Forecast",
	icon: "sun",
};
test("discovers static and generated resources in module order", async () => {
	const apps = await discoverApps(
		{
			"./reader/app.ts": {
				order: 2,
				resources: async () => [{ ...resource, id: "article", path: "/blog/article/" }],
			},
			"./weather/app.ts": { order: 1, resources: [resource] },
			"./about/app.ts": { resources: [{ ...resource, id: "about", path: "/about/" }] },
		},
		["./weather/View.astro", "./reader/View.astro", "./about/View.astro"],
	);
	expect(apps.map(({ view }) => view)).toEqual(["weather", "reader", "about"]);
});
test("rejects missing views, invalid metadata and duplicate resources", async () => {
	await expect(discoverApps({ "./weather/app.ts": { resources: [resource] } }, [])).rejects.toThrow(
		"missing View.astro",
	);
	await expect(
		discoverApps({ "./weather/app.ts": { resources: [{ ...resource, title: "" }] } }, [
			"./weather/View.astro",
		]),
	).rejects.toThrow("./weather/app.ts: resource requires title");
	await expect(
		discoverApps({ "./weather/app.ts": { resources: [resource, resource] } }, [
			"./weather/View.astro",
		]),
	).rejects.toThrow("duplicate");
});
