## UI/UX Experimentation

Refer to [DESIGN.md](DESIGN.md) any time an UI/UX experimentation is requested.

---

## App structure

Keep each app easy to find and each feature easy to change. Reserve the root of `src/apps/<app>/` for `app.ts`, `View.astro`, `View.css`, and an optional `client.ts`. Group the rest by feature, keeping related components, behavior, and tests together. Each app chooses its own folder names. A small app can consist entirely of its entry files.

Reader groups its control components and their behavior like this.

```text
src/apps/reader/
├── app.ts
├── View.astro
├── View.css
├── client.ts
└── controls/
    ├── ReadingControls.astro
    ├── SizeLadder.astro
    └── reading-controls.ts
```

---

## App layouts

Each app owns one inner-content stylesheet at `src/apps/<app>/View.css`, loaded by its view in both shells. Size content against the named `app` container established by `.window-content`. The two project layouts are `@container app (width <= 1024px)` for mobile and `@container app (width > 1024px)` for desktop. Use intrinsic sizing, wrapping, and container units between those bounds. Accessible media preferences apply in both layouts.

For behavior that changes with layout, read the inherited `--app-layout` value on a pane child and observe the pane when it resizes. The shell owns viewport detection, scrolling ownership, window placement, and desktop chrome. Verify inner layout at equal pane widths on mobile and in a resized desktop window.

---

## Shell styles

Every page carries both shells, and a visitor's first paint should wait only for the shell it uses. CSS that only one shell needs lives in a file named `*.desktop.css` or `*.mobile.css`, next to the component it styles, and is imported only by its shell sheet: `src/styles/shells/desktop.css` or `src/styles/shells/mobile.css`. `DesktopLayout.astro` links each sheet with its shell's media (`desktopShellMedia` and `mobileShellMedia` in `src/site/viewport.ts`) after the shared stylesheets, so the other shell's sheet downloads without blocking. The links sit at the start of `<body>`, where Gecko and WebKit would paint past them, so a classic inline script (`data-shell-gate`) follows them: it holds parsing until the visitor's own sheet loads, as Chromium does by itself. Write shell rules without the breakpoint, since the link carries it. No other stylesheet may use `@media` on the 1024px shell breakpoint. App views stay shell-agnostic and use `@container app`.

Styles that only load with a feature (such as the lab panel) are imported with `?url` and linked by that feature's script, so they never reach every page. `npm run lint` enforces the shell rules with `scripts/check-shell-styles.mjs`, and `scripts/check-desktop.mjs` verifies the built pages.

---

## Comments

Comment only what the code cannot say on its own: why it takes a non-obvious path, a browser quirk it works around, a constraint that lives in another file. Do not narrate what a line does, restate a name, or comment for the sake of it. A long comment lowers quality rather than raising it.

`npm run lint` enforces a budget with `scripts/check-comment-budget.mjs`: 10 lines atop a file, 2 above a function or anything else, and 1 above each property of an interface or object type. Blank comment lines count. Bare delimiters (`/**`, `*/`) and tool pragmas (`biome-ignore`, `@ts-expect-error`) are free. The agent edit hook and the pre-commit run the same check. When a comment runs over, cut it to what a reader needs. Do not split it to get under the count. Module notes that need more room belong in the file header.

---

## Tests

Tests guard behaviour, not the shape of the code. A unit test exercises logic: inputs to outputs, state transitions, parsing untrusted data, edge cases, or a bug that happened. Browser tests cover what a visitor does: navigation, opening, moving and closing windows, the theme switcher, what persists between visits, and regressions for real bugs. Do not assert exact pixels, colours, computed CSS values, tokens, constants or file structure, and delete a test that only restates the code. When a test fails on one of those, remove the assertion rather than updating the number.

---

## Articles

Start an article with `npm run new:article "Title"`, which creates a draft in `src/content/articles/` without a `published` date. Drafts never leave the author's machine: the pre-commit refuses any staged article that is not `draft: false`. When a commit is refused for that, unstage the article with `git restore --staged <file>` and commit the rest. Never set `draft: false` yourself, since only the author publishes. When an article is committed with `draft: false` and no date, the pre-commit stamps today's date into it. `scripts/check-articles.mjs` does both, and `npm run lint` fails if a tracked article is a draft or has no date.

---

## Approach to implementation

- Spawn one subagent to get context on the codebase and places where changes are required.
- Spawn one subagent to read relevant docs or to search online information only if required.
- Every completed task must end with human-in-the-loop (HITL) test instructions in the following format:

  ```markdown
  # Product Outcome

  A product first description of what was implemented

  # Technical Details

  Bullet list with technical implementation details on how the task was solved. Focus on concrete items.

  # HITL

  Test instructions indicating what to run, what url or route to open, what specific items or flows to run and what visible behaviour confirms the work.
  ```

---
