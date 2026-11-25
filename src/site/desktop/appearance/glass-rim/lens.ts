import { lightConfig } from "../../../appearance/light-config";
import { faceOf } from "./face";
import { blursCanvases, frostFor } from "./frost";
import { type RimDraw, RimRenderer } from "./rim-gl";
import { rimLighting } from "./rim-light";
import { type Glass, type Light, Probe, readGlass, readLight, type Scene } from "./scene";
import {
	beneath,
	ghosts,
	kinds,
	makeLens,
	mark,
	type Optics,
	opaque,
	type Pane,
	phone,
	readOptics,
	rect,
	type Spare,
	type Surface,
	set,
	surfaces,
} from "./surface";

/**
 * The soda-lime glass rim, drawn on the GPU in every engine (styles in
 * src/styles/frosted-glass/rim.css).
 *
 * Each glass surface carries a .glass-lens: a WebGL canvas that shows the desktop through its
 * rounded rim, plus CSS fallback layers for the rim's tint and light. The browser keeps
 * blurring the real backdrop on the face, so whatever lies behind still shows through; the lens
 * draws only the rim and fades into that frost without a seam.
 *
 * Cost control:
 * - A redraw is a few uniforms, in the same frame as the change that caused it.
 * - Layout and each surface's face are measured only when something may have moved; following
 *   the light reads inline tokens and never forces a style or layout pass.
 * - Surfaces whose inputs did not change skip all GPU work.
 * - Contexts start one per frame, compile in parallel, and are pooled, never torn down.
 */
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
		if (follow || this.frame) {
			this.follow();
		}
	}

	surface(el: HTMLElement) {
		const surface = this.surfaces.get(el) ?? makeLens(el, this.pool);
		this.surfaces.set(el, surface);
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
			radius: Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0,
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

	/** Draws in the next frame: for surfaces still waiting on a context or a shader, and for
	 * changes best drawn after that frame's other writes. */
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

	/** Windows open and close with WAAPI animations, which no observer sees; follow them. */
	follow() {
		this.frame = 0;
		const moving = this.world
			.getAnimations({ subtree: true })
			.some((animation) => animation.playState === "running");
		if (moving) {
			this.frame = requestAnimationFrame(() => {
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
			renderer.upload(this.wallpaper, frost, `${this.version}|${blur}`);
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
	 * Keeps one compiled context in the pool, made while the page is idle, so the next window
	 * to open draws its rim without compiling a shader during its opening animation.
	 */
	warm() {
		if (this.pool.length > 0 || !this.optics) {
			return;
		}
		const canvas = document.createElement("canvas");
		const renderer = RimRenderer.create(canvas);
		renderer?.ready();
		this.pool.push({ canvas, renderer });
	}

	/** Contexts are left for the page to release: tearing one down stalls some engines. */
	destroy() {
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
