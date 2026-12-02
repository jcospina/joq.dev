import type { Inks } from "../../../site/wallpaper/palettes";
import { type Key, knobs } from "../../../site/wallpaper/settings";

function pair(name: string, x: Key, y: Key) {
	return { name, x, y };
}
export const charts = [
	{
		id: "strands",
		name: "Strands",
		pairs: [
			pair("Count & length", "amount", "shape"),
			pair("Thickness", "weight", "widthScatter"),
			pair("Ink coverage", "amount", "opacity"),
		],
	},
	{
		id: "flow",
		name: "Flow",
		pairs: [
			pair("Turn & swirl", "heading", "eddy"),
			pair("Bend lines", "xBend", "yBend"),
			pair("Sweep across", "crossBend", "heading"),
		],
	},
	{
		id: "waves",
		name: "Waves",
		pairs: [
			pair("Wave spacing", "xFrequency", "yFrequency"),
			pair("Shift waves", "phaseX", "phaseY"),
		],
	},
	{
		id: "origins",
		name: "Origins",
		pairs: [pair("Spread out", "spreadX", "spreadY"), pair("Pull inward", "cluster", "spreadY")],
	},
] as const;
export type Chart = (typeof charts)[number];

export const inkChannels = [
	{ key: "primary", label: "primary" },
	{ key: "secondary", label: "accent" },
	{ key: "base", label: "base" },
] as const satisfies readonly { key: keyof Inks; label: string }[];
export type InkChannel = (typeof inkChannels)[number]["key"];

export type Pair = ReturnType<typeof pair>;
export const limits = new Map(knobs.map((k) => [k.key, k]));
