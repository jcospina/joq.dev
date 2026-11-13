/** An installed application owns a canonical HTML route; the shell owns its windows. */
export interface AppDefinition {
	id: string;
	path: string;
	title: string;
}
export function createRegistry<T extends AppDefinition>(apps: readonly T[]) {
	const paths = new Map<string, T>();
	const ids = new Set<string>();
	for (const app of apps) {
		if (!/^\/(?:[a-z0-9-]+\/)*$/.test(app.path) || paths.has(app.path) || ids.has(app.id)) {
			throw new Error(`Invalid or duplicate app: ${app.id} (${app.path})`);
		}
		paths.set(app.path, app);
		ids.add(app.id);
	}
	return paths;
}
