# Designing joq.dev

The working production UI is the design reference, including decisions already implemented in the current checkout. Before making candidates, open the target in context, use its controls, and read the component, its styles, and the shared pieces it renders. A lock lives in that code. This guide describes how to read it and run an experiment. It needs no edit when a candidate wins.

## Scope of an experiment

Start from the implementation under review, or from the selected candidate when refining it. The request sets the scope. Explore freely within it and inherit the surrounding design from production. Revisit a shared design decision when the request explicitly opens it.

## What frosted glass means here

**You can see what is behind a surface.** The header and dock let the wallpaper's color and broad shapes through. A window has a translucent frame around a more densely frosted content pane. Each samples the desktop beneath it, so the frame can catch the scenery while a line of text has a quieter ground. Judge a surface by moving it over detail or scrolling content behind the bar. Follow the material tokens used by the [window surfaces](src/components/desktop/Window.css).

**The desktop shares one light source.** Move the daylight slider halfway and follow the curved day/night boundary across a window. Glass, lettering, and icon marks respond where that boundary meets them. Daylight pairs cool paper with dark ink. Night pairs dark glass with warm ink and amber accents. The faint sheen that follows the pointer across a frame is a reflection. The slider controls the light field. Use the existing surface and ink treatments so a new element belongs to the same scene. See the [appearance code](src/site/appearance/) and the [illumination controller](src/site/appearance/illumination.ts).

**Glass holds its shape under pressure.** On an inset control, hover brings out the inner wall and its reflected edge. Press deepens the cut, then the light settles back on release. A switch thumb travels in its track. A pane can move as a whole. Keep the face and label steady under the pointer and avoid adding bounce, squash, or elastic recoil to glass. Reuse the relevant [production control](src/components/controls/) to inherit its feedback, keyboard focus, and accessible states.

## Reviewing on the live desktop

Review experiments on the main site. Add `?lab=true` to the page under review to enable them. Scope candidate styles to `html[data-lab]` and mount experiment controls and behavior only in that mode. Removing the flag returns to production on the same page.

Use a consistent, collapsible floating review panel built from the site's [shared controls](src/components/controls/) and placed directly on the desktop not inside a window, topbar or dock. Let me switch between production and the candidates in place while keeping my content, windows, and lighting. Keep candidate names stable. A small spec disclosure names the parent, describes the visible change, and links any reference that informed it.

## Running a round

When asked for variations or an experiment, research the open design question online before proposing candidates. Choose sources that can answer it. For a material, study photographs or demonstrations that reveal how it behaves as conditions change (i.e how light behaves on glass). For an interaction, consult relevant UX studies and examine working examples of people doing the task. Look for a specific observation you can test in the current design.

Give each candidate a distinct answer to that question. In its spec, link the source and briefly explain which observation shaped the visible or interactive difference. Try the candidates with real content, then share the flagged URL and one line per candidate. Always offer more than 5 candidates.

When a note already specifies the change, apply it directly and verify it in context. Working in lab mode does not by itself call for online research.

## Locking a decision

Before promoting a selected candidate, verify the selected change where it will ship. Check keyboard focus, contrast through the day/night transition, reduced motion, reduced transparency, and forced colors as applicable. For app interiors, compare equal pane widths on mobile and in a resized desktop window as described in [AGENTS.md](AGENTS.md).

Promote the change to the component that owns it and verify it with the flag removed. A component-specific decision belongs beside that component. Shared decisions belong with the existing material, palette, type, or motion definitions that own them. Retire the competing variants for that decision. When the experiment is fully locked, clear its candidates, specs, overrides, and fixtures and hide the review controls. The next round starts from the promoted code.
