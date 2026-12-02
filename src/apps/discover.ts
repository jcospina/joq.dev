import { createRegistry } from "../lib/desktop";
import { resourceProblem } from "./resource";
import type { AppDefinition, AppModule } from "./types";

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
			const problem = resourceProblem(resource);
			if (problem) {
				throw new Error(`${file}: ${problem}`);
			}
			apps.push({ ...resource, view });
		}
	}
	createRegistry(apps);
	return apps;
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
