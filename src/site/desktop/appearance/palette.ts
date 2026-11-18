import { day, dusk, lightConfig, night, nightLines, skyStops } from "./design-config";
// The light field carries two contrast-safe materials. A moving illumination
// boundary reveals each material with its matching ink, rather than mixing inks.
export const surfaces = ["ground", "sky", "paper", "well", "highlight", "accent"] as const;
export function parseColor(color: string): number[] {
	const hex = color.startsWith("#");
	const values = color.match(hex ? /[a-f\d]{2}/gi : /[\d.]+/g);
	if (values?.length !== 3) throw new Error(`Invalid palette color: ${color}`);
	return values.map((value) => (hex ? Number.parseInt(value, 16) : Number(value)));
}
export function luminance(c: number[]) {
	const [r, g, b] = c.slice(0, 3).map((v) => {
		const s = v / 255;
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: number[], b: number[]) {
	const x = luminance(a),
		y = luminance(b);
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c: number[]) => `rgb(${c.map((v) => v.toFixed(3)).join(" ")})`;
const smooth = (t: number) => {
	t = Math.max(0, Math.min(1, t));
	return t * t * (3 - 2 * t);
};
export function paletteAt(value: number) {
	const t = Math.max(0, Math.min(1, (Number.isFinite(value) ? value : 0) / 100));
	const warmth = Math.sin(Math.PI * t);
	const cool = smooth((t - 0.45) / 0.55);
	const result: Record<string, string> = {};
	for (const key of surfaces) {
		const d = parseColor(day[key]);
		const n = mix(parseColor(dusk[key]), parseColor(night[key]), cool);
		const di = key === "accent" ? lightConfig.ink.accentDay : lightConfig.ink.day;
		const ni = key === "accent" ? lightConfig.ink.accentNight : lightConfig.ink.night;
		const dm = key === "accent" ? di : lightConfig.ink.dayMuted;
		const nm = key === "accent" ? ni : lightConfig.ink.nightMuted;
		result[`${key}-day`] = css(d);
		result[`${key}-night`] = css(n);
		result[`${key}-day-ink`] = di;
		result[`${key}-night-ink`] = ni;
		result[`${key}-day-muted`] = dm;
		result[`${key}-night-muted`] = nm;
		result[key] = css(mix(d, n, t)); // fallback, borders and non-content decoration
		result[`${key}-ink`] = css(mix(parseColor(di), parseColor(ni), t));
		result[`${key}-muted`] = css(mix(parseColor(dm), parseColor(nm), t));
		result[`${key}-line`] = css(
			mix(parseColor(lightConfig.ink.dayMuted), parseColor(nightLines[key]), t),
		);
	}

	const si = Math.max(0, Math.min(skyStops.length - 2, skyStops.findIndex((s) => s.at >= t) - 1)),
		sa = skyStops[si],
		sb = skyStops[si + 1];
	for (const key of ["ground", "sky"] as const)
		result[key] = css(
			mix(parseColor(sa[key]), parseColor(sb[key]), smooth((t - sa.at) / (sb.at - sa.at))),
		);
	result.ink = result["paper-ink"];
	result.muted = result["paper-muted"];
	result.line = result["paper-line"];
	result["icon-fill"] = result.well;
	result["sun-warmth"] = String(warmth);
	result["wallpaper-gold"] = skyStops[1].ground;
	result["wallpaper-sunset"] = skyStops[2].ground;
	result["cast-x"] = `${lightConfig.shadowTravel * (1 - 2 * t)}px`;
	return result;
}
