// The light field carries two contrast-safe materials. A moving illumination
// boundary reveals each material with its matching ink, rather than mixing inks.
export const surfaces = ["ground", "sky", "paper", "well", "highlight", "accent"] as const;
export function parseColor(color: string): number[] {
	const hex = color.startsWith("#");
	const values = color.match(hex ? /[a-f\d]{2}/gi : /[\d.]+/g);
	if (!values || values.length !== 3) throw new Error(`Invalid palette color: ${color}`);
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
const day = {
	ground: "#b6d8e8",
	sky: "#c5cfee",
	paper: "#f5f8fc",
	well: "#e4ebf5",
	highlight: "#dedaf6",
	accent: "#253fc4",
};
const gold = {
	ground: "#d4a898",
	sky: "#e9bba0",
	paper: "#f8e6d4",
	well: "#e6cdb8",
	highlight: "#e5ccdf",
	accent: "#78374f",
};
const dusk = {
	ground: "#443447",
	sky: "#6a4355",
	paper: "#332d3d",
	well: "#272736",
	highlight: "#3d3048",
	accent: "#e0b5c6",
};
const night = {
	ground: "#101521",
	sky: "#202238",
	paper: "#192231",
	well: "#253247",
	highlight: "#28263e",
	accent: "#b5c3ff",
};
export function paletteAt(value: number) {
	const t = Math.max(0, Math.min(1, (Number.isFinite(value) ? value : 0) / 100));
	const warmth = Math.sin(Math.PI * t);
	const cool = smooth((t - 0.45) / 0.55);
	const result: Record<string, string> = {};
	for (const key of surfaces) {
		const d = mix(parseColor(day[key]), parseColor(gold[key]), warmth);
		const n = mix(parseColor(dusk[key]), parseColor(night[key]), cool);
		const di = key === "accent" ? "#fff9f5" : "#19263e";
		const ni = key === "accent" ? "#182039" : "#f3f1fa";
		const dm = key === "accent" ? di : "#344053";
		const nm = key === "accent" ? ni : "#c5c9dc";
		result[`${key}-day`] = css(d);
		result[`${key}-night`] = css(n);
		result[`${key}-day-ink`] = di;
		result[`${key}-night-ink`] = ni;
		result[`${key}-day-muted`] = dm;
		result[`${key}-night-muted`] = nm;
		result[key] = css(mix(d, n, t)); // fallback, borders and non-content decoration
		result[`${key}-ink`] = css(mix(parseColor(di), parseColor(ni), t));
		result[`${key}-muted`] = css(mix(parseColor(dm), parseColor(nm), t));
		result[`${key}-line`] = css(mix(d, n, 0.5));
	}
	const skyStops = [
		{ at: 0, ground: "#b6d8e8", sky: "#c5cfee" },
		{ at: 0.35, ground: "#d8b7aa", sky: "#edc6a6" },
		{ at: 0.6, ground: "#835b7b", sky: "#be858e" },
		{ at: 1, ground: "#101521", sky: "#202238" },
	];
	const si = Math.max(0, Math.min(2, skyStops.findIndex((s) => s.at >= t) - 1)),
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
	result["cast-x"] = `${18 - 36 * t}px`;
	return result;
}
