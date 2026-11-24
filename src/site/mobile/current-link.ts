import type { AppDefinition } from "../../apps/types";

export function currentLink(app: AppDefinition, destination: string) {
	if (app.path === destination) {
		return "page";
	}
	if (app.experiment) {
		return destination === "/experiments/" ? "location" : undefined;
	}
	return app.path.startsWith(destination) ? "location" : undefined;
}
