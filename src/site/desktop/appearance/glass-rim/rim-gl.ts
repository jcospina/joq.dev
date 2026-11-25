import { fragmentShader, vertexShader } from "./rim-shader";

/** Values one draw needs. Lengths are CSS px. */
export interface RimDraw {
	size: [number, number];
	density: number;
	box: [number, number, number, number];
	radius: number;
	bottomOnly: boolean;
	/** The content pane cut out of a window frame: x, y, width, height (zero when none). */
	hole: [number, number, number, number];
	holeRadius: number;
	rim: [number, number, number, number];
	softProfile: boolean;
	dispersion: number;
	reach: number;
	world: [number, number];
	wallpaperFx: [number, number, number];
	origin: number;
	stops: [number, number, number, number];
	ground: number[];
	ghosts: number[];
	ghostRadii: number[];
	tintDay: number[];
	tintNight: number[];
	faceTintDay: number[];
	faceTintNight: number[];
	nightRadius: number;
	layerShapes: number[];
	layerColors: number[];
	faceBlur: number;
	saturation: number;
	texelScale: number;
	/** Blur of the two pre-blurred wallpaper copies (0 when there are none). */
	frostSigmas: [number, number];
}

/** Pre-blurred copies of the wallpaper for deep frost, with the blur each one holds. */
export interface Frost {
	a: HTMLCanvasElement;
	b: HTMLCanvasElement;
	sigmas: [number, number];
}

type Setter = (gl: WebGL2RenderingContext, at: WebGLUniformLocation, value: RimDraw) => void;
type Vector = keyof {
	[K in keyof RimDraw as RimDraw[K] extends number[] ? K : never]: true;
};
type Scalar = keyof { [K in keyof RimDraw as RimDraw[K] extends number ? K : never]: true };

const vec = (key: Vector, size: 1 | 2 | 3 | 4): Setter => {
	const methods = { 1: "uniform1fv", 2: "uniform2fv", 3: "uniform3fv", 4: "uniform4fv" } as const;
	return (gl, at, v) => v[key].length > 0 && gl[methods[size]](at, v[key]);
};
const num =
	(key: Scalar): Setter =>
	(gl, at, v) =>
		gl.uniform1f(at, v[key]);
const flag =
	(key: "bottomOnly" | "softProfile"): Setter =>
	(gl, at, v) =>
		gl.uniform1i(at, Number(v[key]));

// "buffer" (the drawing buffer in CSS px) is set in draw(), from the canvas itself.
const setters: Record<string, Setter> = {
	size: vec("size", 2),
	density: num("density"),
	box: vec("box", 4),
	radius: num("radius"),
	bottomOnly: flag("bottomOnly"),
	hole: vec("hole", 4),
	holeRadius: num("holeRadius"),
	rim: vec("rim", 4),
	softProfile: flag("softProfile"),
	dispersion: num("dispersion"),
	reach: num("reach"),
	world: vec("world", 2),
	wallpaperFx: vec("wallpaperFx", 3),
	origin: num("origin"),
	stops: vec("stops", 4),
	"ground[0]": vec("ground", 3),
	ghostCount: (gl, at, v) => gl.uniform1i(at, v.ghosts.length / 4),
	"ghosts[0]": vec("ghosts", 4),
	"ghostRadii[0]": vec("ghostRadii", 1),
	tintDay: vec("tintDay", 4),
	tintNight: vec("tintNight", 4),
	faceTintDay: vec("faceTintDay", 4),
	faceTintNight: vec("faceTintNight", 4),
	nightRadius: num("nightRadius"),
	"layerShapes[0]": vec("layerShapes", 4),
	"layerColors[0]": vec("layerColors", 4),
	faceBlur: num("faceBlur"),
	saturation: num("saturation"),
	texelScale: num("texelScale"),
	frostSigmas: vec("frostSigmas", 2),
};

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
	const shader = gl.createShader(type);
	if (!shader) {
		return null;
	}
	gl.shaderSource(shader, source);
	gl.compileShader(shader);
	return shader;
}

/** Starts linking without waiting for it; ready() asks whether the driver has finished. */
function link(gl: WebGL2RenderingContext) {
	const program = gl.createProgram();
	const vertex = compile(gl, gl.VERTEX_SHADER, vertexShader);
	const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentShader);
	if (!(program && vertex && fragment)) {
		return null;
	}
	gl.attachShader(program, vertex);
	gl.attachShader(program, fragment);
	gl.linkProgram(program);
	return { program, fragment };
}

const rect = (x0: number, y0: number, x1: number, y1: number) => [
	...[x0, y0, x1, y0, x0, y1],
	...[x0, y1, x1, y0, x1, y1],
];

/**
 * Rectangles (as triangles, CSS px) that cover the rim band and nothing else. Near a large
 * corner the band curves inward, so the strips widen by the corner's bulge.
 */
function geometry(v: RimDraw) {
	const [w, h] = v.size;
	const r = Math.min(v.radius, w / 2, h / 2);
	const band = Math.min(v.rim[0] + r * (1 - Math.SQRT1_2) + 1, w / 2, h / 2);
	if (v.bottomOnly) {
		return rect(0, h - band, w, h);
	}
	return [
		...rect(0, 0, w, band),
		...rect(0, h - band, w, h),
		...rect(0, band, band, h - band),
		...rect(w - band, band, w, h - band),
	];
}

const units = ["wallpaper", "frostA", "frostB"] as const;

/**
 * One WebGL2 context per glass surface, drawing its rim on demand. Contexts are pooled and
 * reused by lens.ts rather than torn down: releasing one stalls the page in some engines.
 */
export class RimRenderer {
	readonly locations = new Map<string, WebGLUniformLocation>();
	textures: (WebGLTexture | null)[] = [];
	corners: WebGLBuffer | null = null;
	linked = false;
	wallpaperVersion = "";
	shapeKey = "";
	vertices = 0;

	private constructor(
		readonly canvas: HTMLCanvasElement,
		readonly gl: WebGL2RenderingContext,
		readonly program: { program: WebGLProgram; fragment: WebGLShader },
		/** COMPLETION_STATUS_KHR where the driver compiles in parallel, so nothing blocks. */
		readonly completion: number | null,
	) {}

	static create(canvas: HTMLCanvasElement) {
		const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false });
		const parallel = gl?.getExtension("KHR_parallel_shader_compile");
		const program = gl && link(gl);
		return gl && program
			? new RimRenderer(canvas, gl, program, parallel?.COMPLETION_STATUS_KHR ?? null)
			: null;
	}

	/** True once the shader is linked and set up; false while it compiles; null if it failed. */
	ready() {
		const { gl, program: built } = this;
		if (this.linked) {
			return true;
		}
		if (this.completion !== null && !gl.getProgramParameter(built.program, this.completion)) {
			return false;
		}
		if (!gl.getProgramParameter(built.program, gl.LINK_STATUS)) {
			console.warn("Glass rim shader failed:", gl.getShaderInfoLog(built.fragment));
			return null;
		}
		this.setup(built.program);
		this.linked = true;
		return true;
	}

	private setup(program: WebGLProgram) {
		const { gl } = this;
		gl.useProgram(program);
		for (const name of [...Object.keys(setters), "buffer"]) {
			const at = gl.getUniformLocation(program, name);
			if (at) {
				this.locations.set(name, at);
			}
		}
		this.corners = gl.createBuffer();
		gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
		const corner = gl.getAttribLocation(program, "corner");
		gl.enableVertexAttribArray(corner);
		gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
		this.textures = units.map((name, unit) => {
			gl.uniform1i(gl.getUniformLocation(program, name), unit);
			gl.activeTexture(gl.TEXTURE0 + unit);
			const texture = gl.createTexture();
			gl.bindTexture(gl.TEXTURE_2D, texture);
			gl.texParameteri(
				gl.TEXTURE_2D,
				gl.TEXTURE_MIN_FILTER,
				unit ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR,
			);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
			return texture;
		});
	}

	/** Uploads the wallpaper (and its frosted copies) when they changed since the last upload. */
	upload(source: HTMLCanvasElement, frost: Frost | null, version: string) {
		if (version === this.wallpaperVersion || !source.width) {
			return;
		}
		const { gl } = this;
		gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
		for (const [unit, image] of [source, frost?.a, frost?.b].entries()) {
			if (image) {
				gl.activeTexture(gl.TEXTURE0 + unit);
				gl.bindTexture(gl.TEXTURE_2D, this.textures[unit] ?? null);
				gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
			}
		}
		// Mip levels let the rim blur progressively toward the frosted face.
		gl.activeTexture(gl.TEXTURE0);
		gl.generateMipmap(gl.TEXTURE_2D);
		this.wallpaperVersion = version;
	}

	draw(values: RimDraw) {
		const { gl } = this;
		this.fit(values);
		gl.viewport(0, 0, this.canvas.width, this.canvas.height);
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		for (const [name, at] of this.locations) {
			setters[name]?.(gl, at, values);
		}
		const buffer = this.locations.get("buffer");
		if (buffer) {
			gl.uniform2f(buffer, this.canvas.width / values.density, this.canvas.height / values.density);
		}
		this.shape(values);
		gl.drawArrays(gl.TRIANGLES, 0, this.vertices);
	}

	/**
	 * Sizes the drawing buffer in 128-pixel steps, so resizing a window reuses it for most
	 * frames instead of reallocating it on every one. The lens clips the spare edge.
	 */
	fit({ size, density }: RimDraw) {
		const { canvas } = this;
		const step = (length: number, current: number) => {
			const needed = Math.max(1, Math.ceil(length * density));
			const fits = current >= needed && current - needed < 256;
			return fits ? current : Math.ceil(needed / 128) * 128;
		};
		const width = step(size[0], canvas.width);
		const height = step(size[1], canvas.height);
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
			canvas.style.width = `${width / density}px`;
			canvas.style.height = `${height / density}px`;
		}
	}

	/** Rebuilds the geometry when the surface or its rim changes shape. */
	shape(values: RimDraw) {
		const key = JSON.stringify([values.size, values.rim[0], values.radius, values.bottomOnly]);
		if (key === this.shapeKey) {
			return;
		}
		const points = geometry(values);
		this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.corners);
		this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(points), this.gl.STATIC_DRAW);
		this.shapeKey = key;
		this.vertices = points.length / 2;
	}

	clear() {
		this.gl.clearColor(0, 0, 0, 0);
		this.gl.clear(this.gl.COLOR_BUFFER_BIT);
	}
}
