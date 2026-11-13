# Desktop library

This is a local TypeScript library, with no package manifest, publishing setup, runtime dependencies, Astro imports, site content, or bundled skin. Import its source through your application's TypeScript build. Plain JavaScript applications can consume the compiled ES modules; browsers do not execute the `.ts` sources directly.

## Modules

- `index.ts`: headless entry point. Exports the state reducer, geometry constraints, registry, and snapshot validation. Safe on the server, without a DOM.
- `core/model.ts`: immutable window transitions, stacking, resource reuse, and geometry.
- `core/registry.ts`: minimal application identity (`id`, `path`, `title`) and collision validation. Hosts may extend the manifest.
- `core/history.ts`: validation of persisted workspace snapshots.
- `browser/index.ts`: optional imperative DOM adapter. Importing it does not initialize a desktop or access the DOM.
- `browser/desktop.ts`: explicit instance lifecycle, rendering, loading, keyboard interaction, focus, and optional browser history.
- `browser/gestures.ts` and `geometry.ts`: pointer gestures and DOM geometry, including animation cleanup.
- `browser/dom.ts`: unique DOM IDs and accessible-reference rewriting per desktop and window.
- `browser/html-loader.ts`: optional HTML-document loader. Custom loaders can return window elements without fetching routes.
- `browser/types.ts`: the browser adapter's configuration contract.

The joq.dev integration is in `src/site/desktop/`; Astro views are in `src/components/desktop/` and `src/pages/`; its skin is in `src/styles/desktop/`. None belong to this library.

## Headless use

```ts
import { emptyState, reduce } from "./lib/desktop";

let state = emptyState();
state = reduce(state, { type: "open", path: "/editor/" });
state = reduce(state, { type: "maximize", id: state.active! });
```

A framework can own the state and render these windows itself. Treat reducer state as immutable. The reducer does not fetch content, manage focus, or write history; these are adapter responsibilities.

## DOM use

```ts
import { createDesktop, createHTMLLoader } from "./lib/desktop/browser";

const desktop = createDesktop({
	root: shell, // wrapper containing windows, launcher, and taskbar
	desktop: surface, // positioned container for windows
	tasks: taskbar,
	launcher: menu,
	toggle: menuButton,
	status: liveRegion,
	apps: [{ id: "editor", path: "/editor/", title: "Editor" }],
	load: createHTMLLoader(document),
	// Alternatively: load: async (app, signal) => renderWindow(app, signal)
	mount(node, app) {
		return initializeApp(node, app); // optional cleanup function
	},
});

desktop.open("/editor/");
const snapshot = desktop.getState(); // detached copy
const id = snapshot.active!;
desktop.dispatch({ type: "minimize", id });
desktop.destroy(); // idempotent: removes owned windows/tasks and their effects
```

The element variables above are supplied by the host; no global IDs are required. Provide a `role="status"` live region and accessible labels for shell controls. The launcher should contain links to installed apps. Each loaded window must be a fresh element with a focusable `[data-drag]` title bar and a `[data-maximize]` control. Add `[data-close]`, `[data-minimize]`, and `[data-resize]` controls as needed. Optional `[data-window-icon]` content is copied into its taskbar button. Window titles and labels belong to the host markup.

The adapter sets inline geometry and stacking, `hidden`, and the classes `active` and `maximized`; error windows also use `window` and `[data-load-error]` so the host can supply their default size. Supply positioning and maximized styles in the host skin, including rules that preserve the semantics of `hidden`. The adapter owns its window and taskbar DOM. Do not have a framework also reconcile these subtrees; use the core directly if the framework should render windows.

`initialPath` and `initialWindow` hydrate already-rendered content without a fetch. An optional `windowTemplate` supplies delayed loading chrome; otherwise loading is announced through `status`. `mount` can run for loading/error windows too and should tolerate their lack of app controls. Its cleanup runs on replacement, close, or destruction. Rejected loads show a retry button and ordinary document link. Aborted or stale loads never mount after close or destruction, even if a loader ignores the signal. Destroy also cancels gestures, animation frames, delegated listeners, and placeholder timers; it leaves the host shell in place for reuse.

Paths are canonical local routes with trailing slashes and lowercase alphanumeric/hyphen segments (for example `/tools/editor/`). One window is allowed per path. Unknown paths are ignored by the browser adapter. For HTML loading, the server must return a document containing `[data-window]`; scripts outside that subtree are not imported, and embedded scripts are not an app initialization mechanism. Only load trusted content.

History is off by default. `history: true` opts into page URL ownership, Back/Forward restoration, and the `history.state.desktop` field; other host history fields are retained. Use it for only one desktop per document, without a competing router. `onActiveChange` lets the host update metadata; the library never writes page titles, meta tags, or site-specific data. Separate sibling roots support independent desktops with unique DOM IDs. Nested desktop roots are not supported.

## Verification

`npm run test:desktop` runs this library's unit tests and real-browser tests, with no site or application dependencies. The unit suite covers the DOM-free core, browser adapter, loader, and server-safe imports. `npm run typecheck` includes the standalone `tsconfig.json` here, which has no Astro configuration or ambient types.

`browser/desktop.spec.mjs` imports the library through the minimal mock host in `browser/fixtures/`. It verifies lazy opening, resource reuse, focus, close, pointer and keyboard geometry, minimize/maximize/restore, show-desktop, load failures and cancellation, opt-in history, and lifecycle cleanup across repeated 20-window cycles. The fixture supplies only the host markup/CSS contract and mock load/mount callbacks. It imports no site content, styles, routes, or real apps. Cleanup assertions do not claim a particular frame rate or latency.

Install Chromium once with `npx playwright install chromium`. `npm run test:browser` runs just these browser tests, automatically starting and stopping a Vite fixture server without an Astro build. CI and `npm run validate` run the same tests. `npm test` additionally runs site-specific tests outside this library.
