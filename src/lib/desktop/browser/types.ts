import type { DesktopState, Rect } from "../core/model";
import type { AppDefinition } from "../core/registry";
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
	apps: readonly AppDefinition[];
	initialPath?: string;
	/** Restored by the host on a new visit. Browser history takes precedence. */
	initialState?: DesktopState;
	onStateChange?(state: DesktopState): void;
	/** Last bounds to use when reopening a closed app. */
	preferredRect?(path: string): Rect | undefined;
	initialWindow?: HTMLElement | null;
	windowTemplate?: HTMLTemplateElement;
	/** Optional failure window with a [data-retry] button and a [data-native] link. */
	errorTemplate?: HTMLTemplateElement;
	/** Return a fresh, detached window element. Respect the signal where possible. */
	load(app: AppDefinition, signal: AbortSignal): Promise<HTMLElement>;
	/** Attach app behavior; returned cleanup runs on replacement, close, and destroy. */
	mount?(node: HTMLElement, app: AppDefinition): void | (() => void);
	/** Optional presentation hook. Exit animations run on inert windows. */
	animateWindow?(node: HTMLElement, change: WindowChange): Animation | undefined;
	onActiveChange?(app: AppDefinition | undefined): void;
	/** Opt in only when this desktop owns the page URL. Defaults to false. */
	history?: boolean;
	/** Host query string to retain when navigating between apps. */
	historySearch?: string;
}
