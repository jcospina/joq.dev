import type { DesktopApp } from "../lib/desktop";

/** Serializable resource metadata; never contains a view, controller or article body. */
export interface Resource extends DesktopApp {
	description: string;
	icon: string;
	launcher?: boolean;
	experiment?: boolean;
	desktopOnly?: boolean;
	/** Full screen on mobile: the shell pauses the wallpaper render while it is open. */
	occludesWallpaper?: boolean;
	kind?: "article" | "status";
	published?: string;
	contentId?: string;
}
export interface AppDefinition extends Resource {
	/** The app folder whose View.astro renders this resource. */
	view: string;
}
export interface AppViewProps {
	app: AppDefinition;
}
export interface AppModule {
	order?: number;
	/** Classes that place and size this app's windows on the desktop. */
	frame?: string;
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
