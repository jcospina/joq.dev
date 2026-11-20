## UI/UX Experimentation

You are the design team; I am the creative director. You research, design and self-critique on your own. I review the working experiment on the live desktop and give visual notes. Don't write reports or briefs.

### The Lab

Use the live desktop at `/lab` for every experiment. Put the experiment controls on that desktop and wire them directly to the rendered component. I should be able to choose a candidate, use the real apps, and switch back to the current production baseline in the same workspace.

Build a separate preview, comparison page, or lab app only when I explicitly ask for one.

Keep a small toggleable **spec panel** in the experiment controls. Include the candidate’s name, its idea in one line, its key decisions (type, palette, material, motion), its references with links, and **what changed from its parent**. That panel is the documentation.

Scope candidate styles and behavior to the component under study on the lab desktop.

### Two modes: read my note first

Every request is one of these two. **If you're unsure which, it's Refine.**

**Explore: go wide.**
For a new experiment, or when I ask for new directions, alternatives or a wildcard.

- Research real references online first (portfolios, design galleries, type foundries, and sources outside the web: print, packaging, signage, industrial design, old operating systems). Don't design from memory.
- Produce several (≈8–10) candidates that are genuinely different from each other: different ideas, not one idea in different colors.
- Range from safe to wild.
- Try each candidate on the same desktop components and content so the comparison is fair.

**Refine: go narrow.**
For any note about specific candidates or specific aspects ("color and motion only", "push B", "merge A's type with C").

- **Whatever I didn't mention stays frozen.** Fork the named candidate(s) and change _only_ the aspects I named. Layout, type, material, content and everything else stays identical, so the differences are easy to read.
- Produce variants (≈8–10) of that one change, ranging from subtle to bold.
- Don't invent new directions, swap typefaces, or redesign layouts unless asked.
- The spec panel lists exactly what changed.

### Do

- Make decisions concrete: real typeface names, exact colors, exact values. If a quality can't be pointed to on the page, it isn't there.
- Give each Explore candidate one memorable signature move, and let everything else support it.
- Stay within the desktop-and-windows metaphor and the frosted-glass foundation. Find range inside it (different eras, materials and personalities of "desktop").
- Critique your own work before showing it. Drop anything that looks like a template, would fit someone else's portfolio unchanged, or is nearly identical to another candidate.
- Test on real content: a long article, a dense list, overlapping windows.
- Keep one single consistent lab with its controls.

### Don't

- Don't default to the "average website": Inter/Roboto headings, Tailwind or Bootstrap blues and slates, purple gradients, blurry gradient blobs, centered hero + three cards, the same rounded card everywhere, emoji as decoration, generic white-10%-blur glass. Use any of these only on purpose.
- Don't describe with empty adjectives (modern, clean, sleek). Show the decision instead.
- Don't change more than the note asked for.
- Show me the working experiment for review.
- Remove discarded variants from the lab.

### How I give notes

Short and visual: _kill_, _keep_, _push_ (more extreme), _pull back_, _more X / less Y_, _merge A + B_, _explore around B_, _only <aspect>_, _wildcard_. Read the note, pick the mode, run the round, and reply with one line per new candidate plus the lab link.

### Lock

When I say **"lock <candidate>"**:

1. Stress-test it: edge-case content, mobile, light/dark, reduced motion, contrast on glass.
2. Turn it into the system: foundations, design tokens (primitive → semantic → component), and components built from small to large.
3. Use the production tokens and components as the source of truth for the locked design.
4. Retire the competing variants for the decision that was locked.
5. Once every decision in the experiment is locked and the selected work is promoted, reset the lab. Remove the finished experiment’s controls, specs, overrides, and temporary fixtures. The live desktop now uses the promoted production design as its baseline.
