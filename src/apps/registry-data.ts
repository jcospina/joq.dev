import type { AppDefinition } from "./types";

function isApp(value: unknown): value is AppDefinition {
	if (typeof value !== "object" || value === null) {
		return false;
	}
	const app: Record<string, unknown> = { ...value };
	const textFields = ["id", "path", "title", "description", "view", "icon"] as const;
	if (!textFields.every((key) => typeof app[key] === "string")) {
		return false;
	}
	return (
		["showWindowTitle", "launcher", "experiment", "desktopOnly", "occludesWallpaper"].every(
			(key) => app[key] === undefined || typeof app[key] === "boolean",
		) &&
		(app.kind === undefined || app.kind === "article" || app.kind === "status") &&
		(app.published === undefined || typeof app.published === "string") &&
		(app.contentId === undefined || typeof app.contentId === "string")
	);
}

export function readAppRegistry(serialized: string): AppDefinition[] {
	const data: unknown = JSON.parse(serialized);
	if (!Array.isArray(data) || !data.every(isApp)) {
		throw new Error("Invalid application registry");
	}
	return data;
}
