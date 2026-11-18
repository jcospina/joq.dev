import { query } from "../../dom";

/** Decorative motion never changes window geometry or the slider's light field. */
export function mountAfterglow(world: HTMLElement) {
	const abort = new AbortController();
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	const toggle = query<HTMLButtonElement>("[data-motion-toggle]", world);
	let paused = false,
		frame = 0,
		x = 50,
		y = 35;
	try {
		paused = localStorage.getItem("joq-afterglow-motion") === "paused";
	} catch {}
	const sync = () => {
		world.dataset.motion = paused || reduced.matches ? "paused" : "on";
		toggle.disabled = reduced.matches;
		const label = reduced.matches
			? "Reduced motion enabled"
			: paused
				? "Resume ambient motion"
				: "Pause ambient motion";
		toggle.title = label;
		toggle.setAttribute("aria-label", label);
	};
	toggle.addEventListener(
		"click",
		() => {
			paused = !paused;
			sync();
			try {
				localStorage.setItem("joq-afterglow-motion", paused ? "paused" : "on");
			} catch {}
		},
		{ signal: abort.signal },
	);
	reduced.addEventListener("change", sync, { signal: abort.signal });
	world.addEventListener(
		"pointermove",
		(e) => {
			if (paused || reduced.matches) return;
			const r = world.getBoundingClientRect();
			x = (100 * (e.clientX - r.left)) / r.width;
			y = (100 * (e.clientY - r.top)) / r.height;
			if (!frame)
				frame = requestAnimationFrame(() => {
					frame = 0;
					world.style.setProperty("--sheen-x", `${x}%`);
					world.style.setProperty("--sheen-y", `${y}%`);
				});
		},
		{ signal: abort.signal },
	);
	sync();
	return () => {
		abort.abort();
		cancelAnimationFrame(frame);
	};
}
