/**
 * The soda-lime glass rim, drawn on the GPU in every engine (styles in frosted-glass/rim.css). Each
 * surface's .glass-lens canvas draws only the rim and fades into the browser's frost on the face.
 *
 * Cost rules:
 * - A redraw is a few uniforms, in the same frame as the change that caused it.
 * - Layout and faces are measured only when something may have moved; light reads inline tokens.
 * - Surfaces whose inputs did not change skip all GPU work.
 * - Contexts start one per frame and are pooled with a warm spare: opening a window sets uniforms.
 * - One frame chain follows the animations that move a surface; draws in between never fork it.
 */
import { lightConfig } from "../../../appearance/light-config";
import { cssNumber } from "./css-number";
import { faceOf } from "./face";
import { blursCanvases, frostFor } from "./frost";
import { RimRenderer } from "./rim-gl";
import { rimLighting } from "./rim-light";
import { Probe, readGlass, readLight } from "./scene";
import {
	beneath,
	ghosts,
	kinds,
	makeLens,
	mark,
	opaque,
	phone,
	readOptics,
	rect,
	set,
	surfaces,
} from "./surface";
import type { Frost, Glass, Light, Optics, Pane, RimDraw, Scene, Spare, Surface } from "./types";

export class Lenses {
	readonly surfaces = new Map<HTMLElement, Surface>();
	readonly pool: Spare[] = [];
	readonly wallpaper: HTMLCanvasElement | null;
	readonly probe: Probe;
	optics: Optics | null = null;
	glass: Glass | null = null;
	light: Light | null = null;
	lightKey = "";
	/** Bumped when the rim's tokens or the wallpaper change, so every surface redraws. */
	version = 0;
	/** Whether layout may have changed since the last measure. */
	moved = true;
	area: DOMRect | null = null;
	panes: Pane[] = [];
	frame = 0;
	/** A pass scheduled for the next frame. */
	pending = 0;
	/** At most one new context per pass, so starting the rim never stalls a frame. */
	created = false;
	/** The wallpaper textures the surfaces last drew with, for the spare to upload ahead. */
	uploaded: { frost: Frost | null; key: string } | null = null;
	/** Idle work preparing the spare context; cancels itself on destroy. */
	warming: (() => void) | null = null;

	constructor(readonly world: HTMLElement) {
		this.wallpaper = world.querySelector<HTMLCanvasElement>(".desktop-wallpaper");
		this.probe = new Probe(world);
	}

	refresh() {
		this.optics = readOptics(this.world);
		this.glass = this.optics ? readGlass(this.world, this.probe) : null;
		this.light = null;
		this.version++;
		this.moved = true;
		this.draw(true);
	}

	scene(): Scene | null {
		if (!this.glass) {
			return null;
		}
		this.light ??= readLight(this.world, this.probe, this.glass.rimTint);
		return { ...this.light, ...this.glass };
	}

	/** Forgets the light when the theme root or the desktop restyled; it is re-read on demand. */
	relight() {
		const lightKey = `${document.documentElement.getAttribute("style")}|${this.world.getAttribute("style")}`;
		if (lightKey !== this.lightKey) {
			this.lightKey = lightKey;
			this.light = null;
		}
	}

	draw(follow = false) {
		const idle = !(this.optics && this.glass) || phone.matches || opaque.matches;
		this.relight();
		this.prune();
		this.created = false;
		const elements = [...this.world.querySelectorAll<HTMLElement>(surfaces)];
		if (this.moved || !this.area) {
			this.measure(elements, idle);
		}
		for (const el of elements) {
			const surface = this.surface(el);
			if (idle) {
				surface.renderer?.clear();
				surface.inputs = "";
				surface.key = "";
				mark(surface.lens, false);
			} else {
				this.update(el, surface);
			}
		}
		if (follow) {
			this.follow();
		}
	}

	surface(el: HTMLElement) {
		const known = this.surfaces.get(el);
		if (known) {
			return known;
		}
		const surface = makeLens(el, this.pool);
		this.surfaces.set(el, surface);
		// The spare went to this surface: prepare the next window's while the page idles.
		this.warm();
		return surface;
	}

	/** Reads layout and each surface's face; the only pass that forces style and layout. */
	measure(elements: HTMLElement[], idle: boolean) {
		this.moved = false;
		this.area = this.world.getBoundingClientRect();
		this.panes = idle ? [] : this.windows();
		for (const el of elements) {
			const surface = this.surface(el);
			surface.shape =
				idle || !this.glass
					? null
					: {
							box: el.getBoundingClientRect(),
							width: el.offsetWidth,
							height: el.offsetHeight,
							className: el.className,
							face: faceOf(el, this.probe, this.glass.rimTint),
						};
		}
	}

	windows(): Pane[] {
		return [...this.world.querySelectorAll<HTMLElement>("#desktop .window")].map((el) => ({
			el,
			box: el.getBoundingClientRect(),
			z: Number(el.style.zIndex) || 0,
			radius: cssNumber(getComputedStyle(el).borderTopLeftRadius),
		}));
	}

	/** Closed windows hand their canvas and context to the pool. */
	prune() {
		for (const [el, surface] of this.surfaces) {
			if (!el.isConnected) {
				this.surfaces.delete(el);
				surface.renderer?.clear();
				surface.canvas.remove();
				this.pool.push({ canvas: surface.canvas, renderer: surface.renderer });
			}
		}
	}

	/** Draws in the next frame, for surfaces still waiting on a context or a shader. */
	retry() {
		this.pending ||= requestAnimationFrame(() => {
			this.pending = 0;
			this.draw();
		});
	}

	update(el: HTMLElement, surface: Surface) {
		const { shape } = surface;
		const area = this.area;
		if (!(shape && area)) {
			return;
		}
		const under = beneath(el, shape.box, this.panes);
		const inputs = [
			rect(shape.box),
			`${area.width}x${area.height}`,
			`${shape.width}x${shape.height}`,
			shape.className,
			...under.map((pane) => rect(pane.box)),
			this.lightKey,
			this.version,
		].join("|");
		if (inputs === surface.inputs) {
			return;
		}
		const drawn = this.paint(el, surface, under);
		mark(surface.lens, drawn);
		// Until the rim draws, keep its inputs stale so the next pass tries again.
		surface.inputs = drawn ? inputs : "";
	}

	/**
	 * Follows WAAPI window animations, which no observer sees, one pass per frame. Only animations on
	 * or around a surface can move it; motion inside one leaves the rim alone.
	 */
	follow() {
		if (this.frame) {
			return;
		}
		const moving = this.world
			.getAnimations({ subtree: true })
			.some((animation) => animation.playState === "running" && movesSurface(animation));
		if (moving) {
			this.frame = requestAnimationFrame(() => {
				this.frame = 0;
				this.moved = true;
				this.draw(true);
			});
		}
	}

	/** Points the rim's light at the desktop's light origin, beyond its top-left corner. */
	aim(surface: Surface, box: DOMRect, area: DOMRect) {
		const origin = -lightConfig.originOffset;
		const x = area.left + origin - (box.left + box.width / 2);
		const y = area.top + origin - (box.top + box.height / 2);
		const length = Math.hypot(x, y) || 1;
		const lx = (x / length).toFixed(2);
		const ly = (y / length).toFixed(2);
		set(surface.lens, "--rim-lx", lx);
		set(surface.lens, "--rim-ly", ly);
		return { x: Number(lx), y: Number(ly) };
	}

	/** Whether the surface's context is ready to draw; asks for another pass while it is not. */
	ready(surface: Surface) {
		if (!(surface.renderer || this.created)) {
			surface.renderer = RimRenderer.create(surface.canvas);
			this.created = true;
		}
		const ready = surface.renderer?.ready();
		// Still compiling, or another surface took this pass's new context: next frame.
		if (ready === false || (!surface.renderer && this.created)) {
			this.retry();
		}
		return ready === true;
	}

	/** Draws a surface's rim if anything changed. Returns whether the GPU draws it. */
	paint(el: HTMLElement, surface: Surface, under: Pane[]) {
		const values = this.values(el, surface, under);
		const renderer = values && this.ready(surface) ? surface.renderer : null;
		if (!(values && renderer)) {
			return false;
		}
		const key = `${JSON.stringify(values)}|${this.version}`;
		if (key === surface.key) {
			return true;
		}
		if (this.wallpaper) {
			const [, blur] = values.frostSigmas;
			const frost =
				blur > 0 ? frostFor(this.wallpaper, this.version, blur, values.texelScale) : null;
			const key = `${this.version}|${blur}`;
			renderer.upload(this.wallpaper, frost, key);
			if (this.uploaded?.key !== key) {
				// New wallpaper textures: bring the spare up to date too.
				this.uploaded = { frost, key };
				this.warm();
			}
		}
		renderer.draw(values);
		surface.key = key;
		return true;
	}

	values(el: HTMLElement, surface: Surface, under: Pane[]): RimDraw | null {
		const kind = kinds.find(({ selector }) => el.matches(selector));
		const { optics, area } = this;
		const { shape } = surface;
		const scene = this.scene();
		if (!(kind && optics && area && shape && scene && shape.width > 4 && shape.height > 4)) {
			return null;
		}
		const { box, width, height, face } = shape;
		// Light-dark colours follow the surface's centre, as the light controller's schemes do.
		const cx = box.left - area.left + box.width / 2 - scene.origin;
		const cy = box.top - area.top + box.height / 2 - scene.origin;
		const night = Math.hypot(cx, cy) <= scene.nightRadius;
		const light = this.aim(surface, box, area);
		const lighting = rimLighting(scene, { ...light, night }, kind.bottomOnly);
		const texelScale = (this.wallpaper?.width ?? area.width) / (area.width || 1);
		const frosts = blursCanvases && Boolean(this.wallpaper) && face.faceBlur >= 2;
		return {
			size: [width, height],
			density: Math.min(devicePixelRatio || 1, 2),
			box: [box.left - area.left, box.top - area.top, box.width, box.height],
			radius: face.radius,
			bottomOnly: kind.bottomOnly,
			hole: face.hole,
			holeRadius: face.holeRadius,
			rim: [optics.width, optics.depth, optics.gap, optics.softness],
			softProfile: optics.soft,
			dispersion: optics.dispersion,
			reach: kind.bottomOnly ? height - 2 : Math.min(width, height) / 2 - 2,
			world: [area.width, area.height],
			wallpaperFx: scene.wallpaperFx,
			origin: scene.origin,
			stops: scene.stops,
			ground: scene.ground.flat(),
			...ghosts(under, area),
			tintDay: scene.tint.day,
			tintNight: scene.tint.night,
			faceTintDay: [...scene.paper.day, face.faceAlpha.day],
			faceTintNight: [...scene.paper.night, face.faceAlpha.night],
			nightRadius: scene.nightRadius,
			layerShapes: lighting.shapes,
			layerColors: lighting.colors,
			faceBlur: face.faceBlur,
			saturation: face.saturation,
			texelScale,
			frostSigmas: frosts ? [face.faceBlur / 3, face.faceBlur] : [0, 0],
		};
	}

	/**
	 * Keeps a compiled spare context with the wallpaper uploaded, so the next window draws its rim
	 * without creating a context, linking a shader or uploading textures while it opens.
	 */
	warm() {
		if (this.warming || !this.optics || phone.matches || opaque.matches) {
			return;
		}
		this.warming = whenQuiet(() => {
			this.warming = null;
			this.prepare();
		});
	}

	/**
	 * One blocking step per quiet period, since each can take several milliseconds where shaders
	 * do not compile in parallel (Gecko): create the context, finish its link, upload the wallpaper.
	 */
	prepare() {
		if (!this.optics) {
			return;
		}
		const spare = this.pool.at(-1);
		if (!spare) {
			const canvas = document.createElement("canvas");
			this.pool.push({ canvas, renderer: RimRenderer.create(canvas) });
			this.warm();
			return;
		}
		const { renderer } = spare;
		const linked = renderer?.linked;
		const ready = renderer?.ready();
		if (ready === false || (ready && !linked)) {
			this.warm();
			return;
		}
		if (ready && this.wallpaper && this.uploaded) {
			renderer?.upload(this.wallpaper, this.uploaded.frost, this.uploaded.key);
		}
	}

	/** Contexts are left for the page to release: tearing one down stalls some engines. */
	destroy() {
		this.warming?.();
		this.optics = null;
		cancelAnimationFrame(this.frame);
		cancelAnimationFrame(this.pending);
		for (const { lens } of this.surfaces.values()) {
			lens.remove();
		}
		this.surfaces.clear();
		this.pool.length = 0;
		this.probe.remove();
	}
}

/** Whether an animation runs on a glass surface or on an element holding one. */
function movesSurface(animation: Animation) {
	const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
	return target !== null && (target.matches(surfaces) || target.querySelector(surfaces) !== null);
}

/**
 * The idle time a step of GPU set-up needs. Browsers grant up to 50ms once nothing is drawing, but
 * only what is left of a frame while something is, so a drag or a window opening never gets one.
 */
const quietMs = 20;

/**
 * Runs `run` once the page is quiet: in an idle period long enough to absorb a blocking GPU call.
 * Where there is no idle callback, it waits a moment instead. Returns a cancel.
 */
function whenQuiet(run: () => void) {
	if (!("requestIdleCallback" in window)) {
		const id = setTimeout(run, 200);
		return () => clearTimeout(id);
	}
	let id = 0;
	const wait = (deadline: IdleDeadline) => {
		if (deadline.timeRemaining() < quietMs) {
			id = requestIdleCallback(wait);
			return;
		}
		run();
	};
	id = requestIdleCallback(wait);
	return () => cancelIdleCallback(id);
}
