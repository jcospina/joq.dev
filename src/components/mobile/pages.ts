import { apps } from "../../apps/catalog";
import type { AppDefinition } from "../../apps/types";

/** Pages the phone bar keeps. Every other launcher moves into the menu on phones. */
const phoneBar = new Set(["about", "blog"]);

export const mobilePages = apps.filter((app) => app.launcher && !app.desktopOnly);

export function inMenu(app: AppDefinition) {
	return !phoneBar.has(app.id);
}
