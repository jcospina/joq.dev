/**
 * Decorative motion never changes window geometry or the slider's light field.
 *
 * The sheen follows the pointer through --sheen-x and --sheen-y on #desktop. Window.desktop.css
 * registers them without inheritance and hands them down only to each window and the layers that
 * paint the sheen, so a pointer frame restyles those few boxes, not every element on the desktop.
 */
export function mountFrameSheen(world: HTMLElement) {
	const abort = new AbortController();
	const desktop = world.querySelector<HTMLElement>("#desktop");
	if (!desktop) {
		return () => abort.abort();
	}
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let frame = 0,
		pointerX = 0,
		pointerY = 0,
		painted = "";
	// The world fills the viewport and only moves when the viewport resizes.
	let area: DOMRect | null = null;
	addEventListener(
		"resize",
		() => {
			area = null;
		},
		{ signal: abort.signal },
	);
	const paint = () => {
		frame = 0;
		if (reduced.matches) {
			return;
		}
		area ??= world.getBoundingClientRect();
		const x = ((100 * (pointerX - area.left)) / area.width).toFixed(2);
		const y = ((100 * (pointerY - area.top)) / area.height).toFixed(2);
		if (`${x} ${y}` === painted) {
			return;
		}
		painted = `${x} ${y}`;
		desktop.style.setProperty("--sheen-x", `${x}%`);
		desktop.style.setProperty("--sheen-y", `${y}%`);
	};
	world.addEventListener(
		"pointermove",
		(e) => {
			pointerX = e.clientX;
			pointerY = e.clientY;
			if (!(frame || reduced.matches)) {
				frame = requestAnimationFrame(paint);
			}
		},
		{ signal: abort.signal, passive: true },
	);
	return () => {
		abort.abort();
		cancelAnimationFrame(frame);
	};
}
