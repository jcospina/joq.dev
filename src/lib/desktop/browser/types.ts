import type { AppDefinition } from "../core/registry";
export interface DesktopOptions {
	/** Event boundary: pass a wrapper containing the shell controls and windows. */
	root: HTMLElement | Document;
	desktop: HTMLElement;
	tasks: HTMLElement;
	launcher: HTMLElement;
	toggle: HTMLButtonElement;
	status: HTMLElement;
	showDesktop?: HTMLElement;
	apps: readonly AppDefinition[];
	initialPath?: string;
	initialWindow?: HTMLElement | null;
	windowTemplate?: HTMLTemplateElement;
	/** Return a fresh, detached window element. Respect the signal where possible. */
	load(app: AppDefinition, signal: AbortSignal): Promise<HTMLElement>;
	/** Attach app behavior; returned cleanup runs on replacement, close, and destroy. */
	mount?(node: HTMLElement, app: AppDefinition): void | (() => void);
	onActiveChange?(app: AppDefinition | undefined): void;
	/** Opt in only when this desktop owns the page URL. Defaults to false. */
	history?: boolean;
}
