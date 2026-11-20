import { defaultPalette } from "../../../apps/wallpaper/palettes";
import { colorMix, type Settings } from "./settings";

const { sin, cos, floor } = Math;
const TAU = Math.PI * 2;
const radians = Math.PI / 180;
const width = 1000;
const height = 600;
function seeded(seed: number) {
	let state = seed;
	return () => {
		state = (Math.imul(1664525, state) + 1013904223) >>> 0;
		return state / 4294967296;
	};
}

function centered(value: number, halfSpan: number, exponent: number) {
	const normalized = value / halfSpan;
	return Math.sign(normalized) * Math.abs(normalized) ** exponent * halfSpan;
}

interface PrintSurface {
	width: number;
	height: number;
	base: readonly string[];
	primary: string;
	secondary: string;
}

export function drawPrint(canvas: HTMLCanvasElement, s: Settings, surface: PrintSurface) {
	canvas.width = Math.max(1, Math.round(surface.width));
	canvas.height = Math.max(1, Math.round(surface.height));
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		return;
	}
	const zoom = Math.max(canvas.width / width, canvas.height / height);
	ctx.setTransform(
		zoom,
		0,
		0,
		zoom,
		(canvas.width - width * zoom) / 2,
		(canvas.height - height * zoom) / 2,
	);
	const random = seeded(s.seed);
	const mix = colorMix(s);
	// Sample the primary share from the strands left after assigning the secondary.
	const primaryThreshold = mix.secondary < 1 ? 1 - mix.primary / (1 - mix.secondary) : 1;
	const secondaryRoll = seeded(s.seed ^ 0x35be47);
	const phase = random() * TAU + s.phaseX * radians,
		tilt = random() * TAU + s.phaseY * radians;
	const freqX = 0.005 * (s.xFrequency / 100),
		freqY = 0.008 * (s.yFrequency / 100);
	const bendX = 2.4 * (s.xBend / 100),
		bendY = 1.6 * (s.yBend / 100),
		cross = 0.65 * (s.crossBend / 100);
	const heading = s.heading * radians;
	const steps = 7 + (s.shape / 100) * 64,
		strands = 350 + (s.amount / 100) * 2750;
	const twist = s.eddy * radians;
	const flow = { phase, tilt, freqX, freqY, bendX, bendY, cross, heading, steps, twist };
	ctx.lineCap = "round";
	for (let i = 0; i < strands; i++) {
		const [x, y] = strandStart(s, random);
		const start = random();
		const ink =
			start >= primaryThreshold
				? surface.primary
				: (surface.base[floor(start * surface.base.length)] ?? surface.primary);
		ctx.strokeStyle = secondaryRoll() < mix.secondary ? surface.secondary : ink;
		const weightRoll = random(),
			alphaRoll = random();
		ctx.lineWidth = Math.max(
			0.08,
			((0.45 + weightRoll * 1.4 + ((weightRoll - 0.5) * 1.4 * (s.widthScatter - 100)) / 100) *
				s.weight) /
				100,
		);
		ctx.globalAlpha = Math.min(1, ((0.3 + alphaRoll * 0.55) * s.opacity) / 100);
		trace(ctx, { x, y }, flow);
	}
}

export type Inks = Pick<PrintSurface, "base" | "primary" | "secondary">;
export function drawToFit(
	canvas: HTMLCanvasElement,
	settings: Settings,
	inks: Inks = defaultPalette,
) {
	const { width, height } = canvas.getBoundingClientRect();
	const ratio = Math.min(devicePixelRatio, 1.5, 1800 / Math.max(width, height));
	drawPrint(canvas, settings, { ...inks, width: width * ratio, height: height * ratio });
}

function strandStart(s: Settings, random: () => number) {
	let x = random() * 1250 - 125;
	let y = random() * 800 - 100;
	if (s.cluster) {
		const exponent = 1 + s.cluster / 100;
		x = 500 + centered(x - 500, 625, exponent);
		y = 300 + centered(y - 300, 400, exponent);
	}
	if (s.spreadX !== 100) {
		x = 500 + ((x - 500) * s.spreadX) / 100;
	}
	if (s.spreadY !== 100) {
		y = 300 + ((y - 300) * s.spreadY) / 100;
	}
	return [x, y] as const;
}

interface StrandFlow {
	phase: number;
	tilt: number;
	freqX: number;
	freqY: number;
	bendX: number;
	bendY: number;
	cross: number;
	heading: number;
	steps: number;
	twist: number;
}

const radiusSquared = (width * 0.3) ** 2;
function trace(
	ctx: CanvasRenderingContext2D,
	point: { x: number; y: number },
	{ phase, tilt, freqX, freqY, bendX, bendY, cross, heading, steps, twist }: StrandFlow,
) {
	let { x, y } = point;
	ctx.beginPath();
	ctx.moveTo(x, y);
	for (let j = 0; j < steps; j++) {
		let angle =
			bendX * sin(x * freqX + phase) +
			bendY * cos(y * freqY + tilt) +
			cross * sin((x + y) * 0.009) +
			heading;
		if (twist) {
			angle += twist * Math.exp(-((x - width / 2) ** 2 + (y - height / 2) ** 2) / radiusSquared);
		}
		x += 3 * cos(angle);
		y += 3 * sin(angle);
		ctx.lineTo(x, y);
	}
	ctx.stroke();
}
