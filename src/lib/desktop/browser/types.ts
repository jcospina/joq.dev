import type { Action, DesktopState, Rect } from "../core/model";
import type { DesktopApp } from "../core/registry";
export type WindowChange = "open" | "close" | { from: DOMRect };

export interface DesktopOptions {
	/** Event boundary: pass a wrapper containing the shell controls and windows. */
	root: HTMLElement | Document;
	desktop: HTMLElement;
	tasks: HTMLElement;
	launcher?: HTMLElement;
	toggle?: HTMLButtonElement;
	/** Focus target when there is no active window. */
	focusFallback?: HTMLElement;
	status: HTMLElement;
	apps: readonly DesktopApp[];
	initialPath?: string;
	/** Restored by the host on a new visit. Browser history takes precedence. */
	initialState?: DesktopState;
	onStateChange?(state: DesktopState): void;
	/** Bounds the visitor gave this app before, reused when it opens again. */
	preferredRect?(path: string): Rect | undefined;
	initialWindow?: HTMLElement | null;
	windowTemplate?: HTMLTemplateElement;
	/** Classes that place and size an app's windows, so its loading window opens like the loaded one. */
	frame?(app: DesktopApp): string | undefined;
	/** Optional failure window with a [data-retry] button and a [data-native] link. */
	errorTemplate?: HTMLTemplateElement;
	/** Return a fresh, detached window element. Respect the signal where possible. */
	load(app: DesktopApp, signal: AbortSignal): Promise<HTMLElement>;
	/** Attach app behavior; returned cleanup runs on replacement, close, and destroy. */
	mount?(node: HTMLElement, app: DesktopApp): void | (() => void);
	/** Optional presentation hook. Exit animations run on inert windows. */
	animateWindow?(node: HTMLElement, change: WindowChange): Animation | undefined;
	onActiveChange?(app: DesktopApp | undefined): void;
	/** Opt in only when this desktop owns the page URL. Defaults to false. */
	history?: boolean;
	/** Host query string to retain when navigating between apps. */
	historySearch?: string;
	/** Query parameter that is "true" while the active window is maximized, so links reopen it so. */
	maximizedParam?: string;
}

export interface DesktopHandle {
	open(path: string): void;
	dispatch(action: Action): void;
	/** Resolves once every initial window has its content or loading frame. */
	ready: Promise<void>;
	/** A copy; changing it does not change the desktop. */
	getState(): DesktopState;
	destroy(): void;
}
