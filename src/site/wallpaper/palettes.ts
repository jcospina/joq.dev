import { amber300, day, ink } from "../appearance/palette-colors";

/** Base inks colour most strands; the two accents take the shares set by the colour mix. */
export interface Inks {
	base: readonly string[];
	primary: string;
	secondary: string;
}
export interface Palette extends Inks {
	name: string;
}

export const defaultPalette: Palette = {
	name: "Desktop",
	base: [day.sky, day.paper, ink.dayMuted],
	primary: day.accent,
	secondary: amber300,
};

export const palettes: readonly Palette[] = [
	defaultPalette,
	{
		name: "Summer Fun",
		primary: "#8ecae6",
		secondary: "#219ebc",
		base: ["#023047", "#ffb703", "#fb8500"],
	},
	{
		name: "Olive Garden Feast",
		primary: "#606c38",
		secondary: "#283618",
		base: ["#fefae0", "#dda15e", "#bc6c25"],
	},
	{
		name: "Fiery Ocean",
		primary: "#780000",
		secondary: "#c1121f",
		base: ["#fdf0d5", "#003049", "#669bbc"],
	},
	{
		name: "Vibrant Color Fiesta",
		primary: "#ffbe0b",
		secondary: "#fb5607",
		base: ["#ff006e", "#8338ec", "#3a86ff"],
	},
];
