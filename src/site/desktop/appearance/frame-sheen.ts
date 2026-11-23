/** Decorative motion never changes window geometry or the slider's light field. */
export function mountFrameSheen(world: HTMLElement) {
	const abort = new AbortController();
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let frame = 0,
		x = 50,
		y = 35;
	world.addEventListener(
		"pointermove",
		(e) => {
			if (reduced.matches) {
				return;
			}
			const r = world.getBoundingClientRect();
			x = (100 * (e.clientX - r.left)) / r.width;
			y = (100 * (e.clientY - r.top)) / r.height;
			if (!frame) {
				frame = requestAnimationFrame(() => {
					frame = 0;
					if (reduced.matches) {
						return;
					}
					world.style.setProperty("--sheen-x", `${x}%`);
					world.style.setProperty("--sheen-y", `${y}%`);
				});
			}
		},
		{ signal: abort.signal },
	);
	return () => {
		abort.abort();
		cancelAnimationFrame(frame);
	};
}
