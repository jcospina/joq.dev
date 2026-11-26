import type { AppDefinition as DesktopApp } from "../lib/desktop";

/** Serializable resource metadata; never contains a view, controller or article body. */
export interface AppDefinition extends DesktopApp {
	view: string;
	description: string;
	icon: string;
	launcher?: boolean;
	experiment?: boolean;
	desktopOnly?: boolean;
	/** A full-screen mobile app whose window hides the desktop background; the mobile shell
	    pauses the background render while it is open. */
	occludesWallpaper?: boolean;
	kind?: "article" | "status";
	published?: string;
	contentId?: string;
}
export type Resource = Omit<AppDefinition, "view">;
export interface AppModule {
	order?: number;
	resources: Resource[] | (() => Promise<Resource[]>);
}
export interface ToolbarHost {
	slot: HTMLElement;
	narrow: MediaQueryList;
}
export type MountToolbar = (host: ToolbarHost) => () => void;

export interface MountedApp {
	mountToolbar?: MountToolbar;
	destroy?(): void;
}

export interface AppClient {
	mount(node: HTMLElement): void | (() => void) | MountedApp;
}
