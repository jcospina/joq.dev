import type { Point } from "../geometry";
import { isolateEmoji } from "./emoji";
import { lightConfig } from "./light-config";

/** Where the last geometry pass found the light origin, the viewport and the faces a step relights. */
interface Field {
	x: number;
	y: number;
	width: number;
	height: number;
	schemes: Placement[];
	inks: Placement[];
}

/** The light origin, native scheme and plain-ink side last written on each lit element. */
type Lit = WeakMap<
	HTMLElement,
	{ x: number; y: number; night: boolean | null; side: Side | undefined }
>;

/** The side of the night boundary a whole box lies on. */
type Side = "day" | "night";

/** A lit element, where it sits on screen, and its own rotation in radians. */
interface Placement {
	el: HTMLElement;
	rect: DOMRect;
	tilt: number;
	/** Upright text whose ink is its only use of the light origin. */
	ink: boolean;
}

/** The light origin in viewport coordinates and the night boundary around it. */
interface Light extends Point {
	radius: number;
	edge: number;
	settled: boolean;
}

// Native text and controls remain the single source of truth. Each material and
// glyph samples one shared radial light field in viewport coordinates.
export function mountIllumination(world: HTMLElement, viewport: HTMLElement = world) {
	const abort = new AbortController();
	let queued = false,
		frame = 0,
		alive = true,
		animateUntil = 0;
	const observedSurfaces = new Set<Element>();
	const lit: Lit = new WeakMap();
	let field: Field | undefined;
	world.style.setProperty("--light-origin", `${-lightConfig.originOffset}px`);
	const geometry = () => {
		cancelAnimationFrame(frame);
		frame = 0;
		if (!alive) {
			return;
		}
		field = paintGeometry(world, viewport, lit);
		if (performance.now() < animateUntil) {
			frame = requestAnimationFrame(geometry);
		}
	};
	// A light step relights elements where the last geometry pass found them and reads no layout;
	// anything that moves them (scroll, drag, resize, transition) queues its own geometry pass.
	const light = () => {
		if (field && alive) {
			paintLight(world, field, lit);
		} else {
			geometry();
		}
	};
	const queue = () => {
		if (!frame) {
			frame = requestAnimationFrame(geometry);
		}
	};
	// At either end of the light every face prints one ink wherever it sits, so motion (above all a
	// scrolling article) skips the pass and leaves the next light step to measure afresh.
	const schedule = () => {
		if (settled(lightProgress(world))) {
			field = undefined;
		} else {
			queue();
		}
	};
	const observer = new MutationObserver((records) => {
		if (!queued && records.some(visible)) {
			queued = true;
			queueMicrotask(() => {
				queued = false;
				if (alive) {
					wrap();
				}
			});
		}
	});
	const wrap = () => {
		observer.disconnect();
		wrapText(world);
		observeSurfaces(world, resize, observedSurfaces);
		observer.observe(world, { subtree: true, childList: true, characterData: true });
		queue();
	};
	const resize = new ResizeObserver(schedule);
	resize.observe(viewport);
	if (viewport !== world) {
		window.addEventListener("scroll", schedule, { signal: abort.signal, passive: true });
	}
	const trackMotion = (duration: number) => {
		animateUntil = Math.max(animateUntil, performance.now() + duration);
		schedule();
	};
	bindGeometryEvents(world, abort.signal, { schedule, light, trackMotion });
	animateUntil = performance.now() + 800;
	wrap();
	geometry();
	return () => {
		alive = false;
		observer.disconnect();
		resize.disconnect();
		observedSurfaces.clear();
		abort.abort();
		cancelAnimationFrame(frame);
	};
}

/**
 * Screen-reader text, such as the light slider's label on every step, is neither wrapped nor
 * painted, and its 1px box cannot move anything: it needs no wrap and no geometry pass.
 */
function visible(record: MutationRecord) {
	const { target } = record;
	return !(target instanceof Element ? target : target.parentElement)?.closest(".sr-only");
}

function transitionDuration(event: TransitionEvent) {
	if (!(event.target instanceof Element)) {
		return 0;
	}
	const transition = event.target
		.getAnimations()
		.find(
			(animation) =>
				animation instanceof CSSTransition && animation.transitionProperty === event.propertyName,
		);
	const endTime = transition?.effect?.getComputedTiming().endTime;
	return typeof endTime === "number" ? endTime : 0;
}

function litProse(world: HTMLElement) {
	// A paragraph paints one gradient behind its glyphs, including inline links,
	// emphasis and code. Its text keeps the browser's native line breaking.
	for (const paragraph of world.querySelectorAll<HTMLElement>(
		"[data-lit-prose] p:not([data-lit-ink])",
	)) {
		paragraph.dataset.litInk = "";
	}
	// An underline cannot take the gradient in Gecko, so each link samples its own side of the
	// boundary and illumination.css inks the underline to match.
	for (const link of world.querySelectorAll<HTMLElement>(
		":is([data-lit-prose], [data-lit-ink]) a:not([data-lit-scheme])",
	)) {
		link.dataset.litScheme = "";
	}
}

function wrapText(world: HTMLElement) {
	litProse(world);
	isolateEmoji(world);
	const walker = document.createTreeWalker(world, NodeFilter.SHOW_TEXT),
		nodes: Text[] = [];
	while (walker.nextNode()) {
		const node = walker.currentNode as Text;
		if (
			!node.textContent?.trim() ||
			node.parentElement?.closest(
				"[data-lit-ink],[data-lit-emoji],svg,textarea,select,script,style,output,.sr-only",
			)
		) {
			continue;
		}
		nodes.push(node);
	}
	for (const text of nodes) {
		// Keep collapsible whitespace in the surrounding line. Inside an inline-block
		// the browser would discard it at either edge of the painted text.
		const start = text.data.search(/[^ \t\r\n\f]/);
		const node = start > 0 ? text.splitText(start) : text;
		const end = node.data.search(/[ \t\r\n\f]+$/);
		if (end > 0) {
			node.splitText(end);
		}
		const span = document.createElement("span");
		span.dataset.litInk = "";
		node.replaceWith(span);
		span.append(node);
	}
}

function bindGeometryEvents(
	world: HTMLElement,
	signal: AbortSignal,
	{
		schedule,
		light,
		trackMotion,
	}: { schedule: () => void; light: () => void; trackMotion: (duration: number) => void },
) {
	world.addEventListener("illuminationchange", light, { signal });
	world.addEventListener("transitionrun", (event) => trackMotion(transitionDuration(event)), {
		signal,
	});
	world.addEventListener("windowmotion", (event) => trackMotion(event.detail), { signal });
	window.addEventListener("resize", schedule, { signal });
	world.addEventListener("pointermove", schedule, { signal });
	world.addEventListener("keydown", schedule, { signal });
	world.addEventListener("click", schedule, { signal });
	world.addEventListener("scroll", schedule, { signal, capture: true });
}

function observeSurfaces(
	world: HTMLElement,
	resize: ResizeObserver,
	observedSurfaces: Set<Element>,
) {
	for (const surface of observedSurfaces) {
		if (!world.contains(surface)) {
			resize.unobserve(surface);
			observedSurfaces.delete(surface);
		}
	}
	for (const surface of world.querySelectorAll(".window,.window-content,[data-drag]")) {
		if (!observedSurfaces.has(surface)) {
			resize.observe(surface);
			observedSurfaces.add(surface);
		}
	}
}

/**
 * Runs on each pointer frame, so it reads all geometry before writing and writes only what changed:
 * a dragged window restyles only its own elements, and still glass restyles nothing.
 */
function paintGeometry(world: HTMLElement, viewport: HTMLElement, lit: Lit): Field | undefined {
	const targets = "[data-lit-ink],[data-lit-surface],[data-lit-scheme]";
	const area = viewport.getBoundingClientRect();
	const data = [...world.querySelectorAll<HTMLElement>(targets)].map((el): Placement => {
		const rect = el.getBoundingClientRect();
		// A hidden element (a closed dialog's photo) paints nothing, and its style read costs
		// several times a visible one's: it is resolved outside the render tree.
		const tilt = rect.width && el.hasAttribute("data-lit-tilt") ? tiltOf(el) : 0;
		const ink =
			!tilt &&
			el.hasAttribute("data-lit-ink") &&
			!el.hasAttribute("data-lit-surface") &&
			!el.hasAttribute("data-lit-scheme");
		return { el, rect, tilt, ink };
	});
	const field: Field = {
		x: area.left - lightConfig.originOffset,
		y: area.top - lightConfig.originOffset,
		width: area.width,
		height: area.height,
		schemes: data.filter(({ el }) => el.hasAttribute("data-lit-scheme")),
		inks: data.filter(({ ink }) => ink),
	};
	const light = lightOf(world, field);
	setChanged(world, "--light-edge", `${light.edge}px`);
	for (const placement of data) {
		relight(placement, light, lit);
	}
	// A settled light leaves moved faces where they were lit, so the next light step measures again.
	return light.settled ? undefined : field;
}

/**
 * Only the radius, native controls' scheme and text left on one side of the boundary depend on the
 * light, so a slider step reads no layout and writes beside the palette, before the frame's style pass.
 */
function paintLight(world: HTMLElement, field: Field, lit: Lit) {
	const light = lightOf(world, field);
	for (const placement of [...field.schemes, ...field.inks]) {
		relight(placement, light, lit);
	}
}

function lightOf(world: HTMLElement, field: Field): Light {
	// One physical pixel of coverage smoothing, independent of display density.
	const edge = 0.5 / (window.devicePixelRatio || 1);
	return { x: field.x, y: field.y, edge, ...paintRadius(world, field) };
}

function lightProgress(world: HTMLElement) {
	return Number(world.style.getPropertyValue("--light-progress")) || 0;
}

function settled(progress: number) {
	return progress <= 0 || progress >= 1;
}

/**
 * The night boundary reaches the far corner of the viewport at full night. At either end it covers
 * every face or none, from any light origin, so a face that moved keeps its ink without a relight.
 */
function paintRadius(world: HTMLElement, { width, height }: Field) {
	const t = lightProgress(world);
	const { originOffset, boundaryOverscan } = lightConfig;
	let radius = t * (Math.hypot(width + originOffset, height + originOffset) + boundaryOverscan);
	let end: Side | undefined;
	if (t <= 0) {
		radius = -2;
		end = "day";
	} else if (t >= 1) {
		radius = 1e6;
		end = "night";
	}
	setChanged(world, "--night-radius", `${radius}px`);
	setData(world, "lightEnd", end);
	return { radius, settled: settled(t) };
}

const angleUnits: Record<string, number> = {
	deg: Math.PI / 180,
	rad: 1,
	grad: Math.PI / 200,
	turn: Math.PI * 2,
};

/** The element's own CSS `rotate`, in radians. Only `[data-lit-tilt]` elements pay for this read. */
function tiltOf(el: HTMLElement) {
	const [, value = "0", unit = "deg"] =
		/(-?[\d.]+)(deg|rad|grad|turn)/.exec(getComputedStyle(el).rotate) ?? [];
	return Number(value) * (angleUnits[unit] ?? 0);
}

/**
 * The light origin in an element's untransformed box, turned back by its tilt. Its size is solved
 * from the rotated bounding box without a layout read, which holds for tilts under 45°.
 */
function localOrigin(r: DOMRect, tilt: number, light: Point): [number, number] {
	if (!tilt) {
		return [light.x - r.left, light.y - r.top];
	}
	const cos = Math.cos(tilt),
		sin = Math.sin(tilt),
		c = Math.abs(cos),
		s = Math.abs(sin),
		square = c * c - s * s || 1;
	const width = (r.width * c - r.height * s) / square,
		height = (r.height * c - r.width * s) / square;
	const dx = light.x - (r.left + r.width / 2),
		dy = light.y - (r.top + r.height / 2);
	return [width / 2 + dx * cos + dy * sin, height / 2 - dx * sin + dy * cos];
}

/**
 * Places one element in the light field unless its paint would not change: the light is settled, it
 * sits where it did, or its text lies wholly on one side and prints that side's plain ink.
 */
function relight(placement: Placement, light: Light, lit: Lit) {
	const { el, rect, tilt } = placement;
	const last = lit.get(el);
	const night = el.hasAttribute("data-lit-scheme") ? sampleNight(rect, light) : null;
	if (last && light.settled && last.night === night) {
		return;
	}
	const [x, y] = localOrigin(rect, tilt, light);
	const side = plainSide(placement, { x, y }, light);
	if (side !== last?.side) {
		setData(el, "litSide", side);
	}
	if (last?.night === night && (side || (last.x === x && last.y === y))) {
		last.side = side;
		return;
	}
	lit.set(el, { x, y, night, side });
	place(el, x, y, night);
}

function place(el: HTMLElement, x: number, y: number, night: boolean | null) {
	el.style.setProperty("--lit-x", `${x}px`);
	el.style.setProperty("--lit-y", `${y}px`);
	if (night !== null) {
		el.style.colorScheme = night ? "dark" : "light";
		el.style.setProperty("--lit-night", String(Number(night)));
	}
}

/** Only upright text under a moving boundary can print one side's plain ink. */
function plainSide({ ink, rect }: Placement, origin: Point, light: Light) {
	return ink && !light.settled ? sideOf(origin, rect, light) : undefined;
}

/** Native control chrome needs a single scheme, so it samples its center in the light field. */
function sampleNight(r: DOMRect, light: Light) {
	return Math.hypot(r.left + r.width / 2 - light.x, r.top + r.height / 2 - light.y) <= light.radius;
}

/**
 * The side of the night boundary a whole box lies on, from a light at (x, y) in the box's own
 * coordinates, or undefined when the boundary crosses it. A pixel of margin covers antialiasing.
 */
function sideOf(
	{ x, y }: Point,
	{ width, height }: DOMRect,
	{ radius, edge }: Light,
): Side | undefined {
	const near = Math.hypot(Math.max(0, -x, x - width), Math.max(0, -y, y - height));
	const far = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
	if (near >= radius + edge + 1) {
		return "day";
	}
	return far <= radius - edge - 1 ? "night" : undefined;
}

function setChanged(el: HTMLElement, name: string, value: string) {
	if (el.style.getPropertyValue(name) !== value) {
		el.style.setProperty(name, value);
	}
}

function setData(el: HTMLElement, key: string, value: string | undefined) {
	if (value === undefined) {
		delete el.dataset[key];
	} else if (el.dataset[key] !== value) {
		el.dataset[key] = value;
	}
}
