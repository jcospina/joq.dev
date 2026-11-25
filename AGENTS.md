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
