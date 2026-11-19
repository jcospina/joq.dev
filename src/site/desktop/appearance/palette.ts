import { day, dusk, lightConfig, night, nightLines, skyStops, sunset } from "./design-config";

// Each side of the moving light field pairs its own contrast-safe material and ink.
export const surfaces = ["ground", "sky", "paper", "well", "highlight", "accent"] as const;
type Surface = (typeof surfaces)[number];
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

function surfaceTokens(key: Surface, t: number, cool: number) {
	const d = parseColor(day[key]);
	const n = mix(parseColor(dusk[key]), parseColor(night[key]), cool);
	const { ink } = lightConfig;
	const foreground =
		key === "accent"
			? { di: ink.accentDay, ni: ink.accentNight, dm: ink.accentDay, nm: ink.accentNight }
			: { di: ink.day, ni: ink.night, dm: ink.dayMuted, nm: ink.nightMuted };
	const { di, ni, dm, nm } = foreground;
	return {
		[`${key}-day`]: css(d),
		[`${key}-night`]: css(n),
		[`${key}-day-ink`]: di,
		[`${key}-night-ink`]: ni,
		[`${key}-day-muted`]: dm,
		[`${key}-night-muted`]: nm,
		[key]: css(mix(d, n, t)),
		[`${key}-ink`]: css(mix(parseColor(di), parseColor(ni), t)),
		[`${key}-muted`]: css(mix(parseColor(dm), parseColor(nm), t)),
		[`${key}-line`]: css(mix(parseColor(ink.dayMuted), parseColor(nightLines[key]), t)),
	};
}

function skyTokens(t: number) {
	const end = skyStops.findIndex((stop) => stop.at >= t);
	const start = Math.max(0, end - 1);
	const a = skyStops[start] ?? skyStops[0];
	const b = skyStops[start + 1] ?? skyStops[1];
	const progress = smooth((t - a.at) / (b.at - a.at));
	return {
		ground: css(mix(parseColor(a.ground), parseColor(b.ground), progress)),
		sky: css(mix(parseColor(a.sky), parseColor(b.sky), progress)),
	};
}

export function paletteAt(value: number): Record<string, string> & { ground: string; sky: string } {
	const t = Math.max(0, Math.min(1, (Number.isFinite(value) ? value : 0) / 100));
	const cool = smooth((t - 0.45) / 0.55);
	const result: Record<string, string> = {};
	for (const key of surfaces) {
		Object.assign(result, surfaceTokens(key, t, cool));
	}
	return Object.assign(result, skyTokens(t), {
		ink: colorToken(result, "paper-ink"),
		muted: colorToken(result, "paper-muted"),
		line: colorToken(result, "paper-line"),
		"icon-fill": colorToken(result, "well"),
		"sun-warmth": String(Math.sin(Math.PI * t)),
		"wallpaper-gold": skyStops[1].ground,
		"wallpaper-sunset": sunset.ground,
		"cast-x": `${lightConfig.shadowTravel * (1 - 2 * t)}px`,
	});
}

export function colorToken(colors: Readonly<Record<string, string>>, key: string) {
	const value = colors[key];
	if (value === undefined) {
		throw new Error(`Missing palette color: ${key}`);
	}
	return value;
}
