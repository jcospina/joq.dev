import { createRegistry } from "../lib/desktop";
import { discoverApps } from "./discover";
import type { AppModule } from "./types";

// This module is build-only. Browser consumers use the serialized document registry.
const modules = import.meta.glob<AppModule>("./*/app.ts", { eager: true, import: "default" });
const views = import.meta.glob("./*/View.astro");
export const apps = await discoverApps(modules, Object.keys(views));
/** Window frames by view. Pages leave them out; the window templates fragment carries them. */
export const frames = Object.fromEntries(
	apps.map(({ view }) => [view, modules[`./${view}/app.ts`]?.frame]),
);
export const registry = createRegistry(apps);
