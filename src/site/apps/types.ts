import type { AppDefinition as DesktopApp } from "../../lib/desktop";

/** Serializable resource metadata; never contains a view, controller or article body. */
export interface AppDefinition extends DesktopApp {
	view: string;
	description: string;
	icon: string;
	launcher?: boolean;
	kind?: "article";
	published?: string;
	contentId?: string;
}
export type Resource = Omit<AppDefinition, "view">;
export interface AppModule {
	order?: number;
	resources: Resource[] | (() => Promise<Resource[]>);
}
export interface AppClient {
	// biome-ignore lint/suspicious/noConfusingVoidType: Controllers may return no cleanup, matching the desktop lifecycle contract.
	mount(node: HTMLElement): void | (() => void);
}
