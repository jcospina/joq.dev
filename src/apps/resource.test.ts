import { expect, test } from "vitest";
import { resourceProblem } from "./resource";

const resource = {
	id: "weather",
	path: "/weather/",
	title: "Weather",
	description: "Forecast",
	icon: "sun",
};

test("accepts a resource with every optional field set", () => {
	expect(resourceProblem(resource)).toBeUndefined();
	expect(
		resourceProblem({
			...resource,
			showWindowTitle: false,
			launcher: true,
			desktopOnly: true,
			occludesWallpaper: false,
			kind: "article",
			published: "2026-01-01",
			contentId: "weather",
		}),
	).toBeUndefined();
});

test("names the field that breaks its rule", () => {
	const { description: _, ...withoutDescription } = resource;
	expect(resourceProblem(null)).toBe("resource must be an object");
	expect(resourceProblem(withoutDescription)).toBe("resource requires description");
	expect(resourceProblem({ ...resource, title: " " })).toBe("resource requires title");
	expect(resourceProblem({ ...resource, desktopOnly: "yes" })).toBe(
		"desktopOnly must be a boolean",
	);
	expect(resourceProblem({ ...resource, published: 2026 })).toBe("published must be a string");
	expect(resourceProblem({ ...resource, kind: "widget" })).toBe("kind must be article or status");
	expect(resourceProblem({ ...resource, kind: "toString" })).toBe("kind must be article or status");
});

test("refuses an experiment that is also a launcher", () => {
	expect(resourceProblem({ ...resource, experiment: true, launcher: true })).toBe(
		"weather cannot be both an experiment and a launcher",
	);
});
