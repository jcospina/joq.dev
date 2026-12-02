import { isResource } from "./resource";
import type { AppDefinition } from "./types";

const isApp = (value: unknown): value is AppDefinition =>
	isResource(value) && "view" in value && typeof value.view === "string";

export function readAppRegistry(serialized: string): AppDefinition[] {
	const data: unknown = JSON.parse(serialized);
	if (!Array.isArray(data) || !data.every(isApp)) {
		throw new Error("Invalid application registry");
	}
	return data;
}
