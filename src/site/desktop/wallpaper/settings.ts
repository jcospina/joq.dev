import { day, lightConfig } from "../appearance/design-config";

const SEED = 14032024;
export const palette = {
	base: [day.sky, day.paper, lightConfig.ink.dayMuted],
	primary: day.accent,
	secondary: "#b88740",
};

function knob<K extends string>(
	key: K,
	label: string,
	[min, max, initial]: [number, number, number],
	unit = "%",
) {
	return { key, label, min, max, initial, unit };
}

export const groups = [
	{
		name: "Strands",
		knobs: [
			knob("amount", "Density", [0, 100, 55]),
			knob("shape", "Strand length", [0, 100, 50]),
			knob("weight", "Thickness", [10, 400, 100]),
			knob("widthScatter", "Width variation", [0, 150, 100]),
			knob("opacity", "Opacity", [5, 150, 100]),
		],
	},
	{
		name: "Flow",
		knobs: [
			knob("heading", "Flow direction", [-180, 180, 0], "°"),
			knob("eddy", "Center twist", [-180, 180, 0], "°"),
			knob("xFrequency", "Waves across", [10, 350, 100]),
			knob("yFrequency", "Waves down", [10, 350, 100]),
			knob("xBend", "Horizontal bend", [-160, 220, 100]),
			knob("yBend", "Vertical bend", [-160, 220, 100]),
			knob("phaseX", "Shift waves across", [-180, 180, 0], "°"),
			knob("phaseY", "Shift waves down", [-180, 180, 0], "°"),
			knob("crossBend", "Diagonal bend", [-220, 280, 100]),
		],
	},
	{
		name: "Starting points",
		knobs: [
			knob("spreadX", "Horizontal spread", [10, 180, 100]),
			knob("spreadY", "Vertical spread", [10, 180, 100]),
			knob("cluster", "Pull toward center", [-65, 160, 0]),
		],
	},
	{
		name: "Color mix",
		knobs: [
			knob("primary", "Primary", [0, 100, 4], ""),
			knob("secondary", "Secondary", [0, 100, 12], ""),
		],
	},
];

type Knob = (typeof groups)[number]["knobs"][number];
export const knobs = groups.flatMap<Knob>((group) => group.knobs);
export type Key = (typeof knobs)[number]["key"];
export type Settings = Record<Key | "seed", number>;
export const defaults = Object.fromEntries([
	["seed", SEED],
	...knobs.map((k) => [k.key, k.initial]),
]) as Settings;

// Unused weight goes to the base palette. Above 100 total, the two accents split all strands.
export function colorMix(s: Settings) {
	const total = Math.max(100, s.primary + s.secondary);
	return { primary: s.primary / total, secondary: s.secondary / total };
}
