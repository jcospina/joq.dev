import { createRegistry } from "../lib/desktop";
import type { AppDefinition, AppModule, Resource } from "./types";

/** Build-side discovery. Modules own resources; folder names select views/controllers. */
export async function discoverApps(modules: Record<string, AppModule>, views: string[]) {
	const apps: AppDefinition[] = [];
	const sorted = Object.entries(modules).sort(
		([a, x], [b, y]) => (x.order ?? 100) - (y.order ?? 100) || a.localeCompare(b),
	);
	for (const [file, module] of sorted) {
		const view = viewFor(file, views);
		const resources =
			typeof module.resources === "function" ? await module.resources() : module.resources;
		if (!Array.isArray(resources)) {
			throw new Error(`${file}: resources must be an array`);
		}
		for (const resource of resources) {
			validateResource(resource, file);
			apps.push({ ...resource, view });
		}
	}
	createRegistry(apps);
	return apps;
}

function validateResource(resource: Resource, file: string) {
	for (const field of ["id", "path", "title", "description", "icon"] as const) {
		if (typeof resource[field] !== "string" || !resource[field].trim()) {
			throw new Error(`${file}: resource requires ${field}`);
		}
	}
	if (resource.showWindowTitle !== undefined && typeof resource.showWindowTitle !== "boolean") {
		throw new Error(`${file}: showWindowTitle must be a boolean`);
	}
	if (resource.experiment !== undefined && typeof resource.experiment !== "boolean") {
		throw new Error(`${file}: experiment must be a boolean`);
	}
	if (resource.experiment && resource.launcher) {
		throw new Error(`${file}: ${resource.id} cannot be both an experiment and a launcher`);
	}
}

function viewFor(file: string, views: string[]) {
	const view = file.split("/").at(-2);
	if (!view) {
		throw new Error(`Invalid module path: ${file}`);
	}
	if (!views.includes(`./${view}/View.astro`)) {
		throw new Error(`${file}: missing View.astro`);
	}
	return view;
}
