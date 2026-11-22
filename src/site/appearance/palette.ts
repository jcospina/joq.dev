import {
	day,
	dusk,
	groundStops,
	lightConfig,
	night,
	nightPaperLine,
	sunset,
} from "./design-config";

type Color = [number, number, number];

export function parseColor(color: string): Color {
	const hex = color.startsWith("#");
	const channels = color.match(hex ? /[a-f\d]{2}/gi : /[\d.]+/g) ?? [];
	const [r, g, b] = channels;
	if (r === undefined || g === undefined || b === undefined || channels.length !== 3) {
		throw new Error(`Invalid palette color: ${color}`);
	}
	const value = (channel: string) => (hex ? Number.parseInt(channel, 16) : Number(channel));
	return [value(r), value(g), value(b)];
}

export function mapColor(color: Color, map: (value: number, index: 0 | 1 | 2) => number): Color {
	return [map(color[0], 0), map(color[1], 1), map(color[2], 2)];
}

export function luminance(color: Color) {
	const [r, g, b] = mapColor(color, (v) => {
		const s = v / 255;
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: Color, b: Color) {
	const x = luminance(a);
	const y = luminance(b);
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const mix = (a: Color, b: Color, t: number) => mapColor(a, (v, i) => v + (b[i] - v) * t);
const css = (color: Color) => `rgb(${color.map((v) => v.toFixed(3)).join(" ")})`;
function smooth(value: number) {
	const t = Math.max(0, Math.min(1, value));
	return t * t * (3 - 2 * t);
}

function groundAt(t: number) {
	const end = groundStops.findIndex((stop) => stop.at >= t);
	const start = Math.max(0, end - 1);
	const a = groundStops[start] ?? groundStops[0];
	const b = groundStops[start + 1] ?? groundStops[1];
	const progress = smooth((t - a.at) / (b.at - a.at));
	return css(mix(parseColor(a.ground), parseColor(b.ground), progress));
}

export function paletteAt(value: number) {
	const t = Math.max(0, Math.min(1, (Number.isFinite(value) ? value : 0) / 100));
	const cool = smooth((t - 0.45) / 0.55);
	const nightSide = (surface: "paper" | "ground" | "accent") =>
		mix(parseColor(dusk[surface]), parseColor(night[surface]), cool);
	const paper = nightSide("paper");
	const accent = nightSide("accent");
	const { ink } = lightConfig;
	return {
		ground: groundAt(t),
		"ground-day": day.ground,
		"ground-night": css(nightSide("ground")),
		"sky-day": day.sky,
		paper: css(mix(parseColor(day.paper), paper, t)),
		"paper-day": day.paper,
		"paper-night": css(paper),
		"paper-day-ink": ink.day,
		"paper-night-ink": ink.night,
		"paper-day-muted": ink.dayMuted,
		"paper-night-muted": ink.nightMuted,
		accent: css(mix(parseColor(day.accent), accent, t)),
		"accent-day": day.accent,
		"accent-night": css(accent),
		ink: css(mix(parseColor(ink.day), parseColor(ink.night), t)),
		line: css(mix(parseColor(ink.dayMuted), parseColor(nightPaperLine), t)),
		"sun-warmth": String(Math.sin(Math.PI * t)),
		"wallpaper-gold": groundStops[1].ground,
		"wallpaper-sunset": sunset.ground,
	};
}
