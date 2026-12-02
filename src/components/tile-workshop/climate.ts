import { surface } from "./tiles";

export const biomes = {
	meadow: {
		label: "Meadow",
		ground: [153, 191, 96],
		water: [80, 169, 180],
		bank: "#ddc488",
		path: "#d8bd83",
		width: 3.3,
		density: 0.09,
		flora: ["oak", "sapling", "flowers", "boulder", "pebbles"],
	},
	forest: {
		label: "Pine forest",
		ground: [95, 149, 97],
		water: [66, 134, 156],
		bank: "#a4a285",
		path: "#b59b75",
		width: 2.4,
		density: 0.2,
		flora: ["pine", "pine", "sapling", "boulder", "moss"],
	},
	marsh: {
		label: "Reed marsh",
		ground: [146, 161, 86],
		water: [82, 150, 137],
		bank: "#b1a576",
		path: "#c2ac7d",
		width: 5,
		density: 0.18,
		flora: ["reeds", "reeds", "willow", "moss", "pebbles"],
	},
	steppe: {
		label: "Dry steppe",
		ground: [200, 175, 105],
		water: [94, 162, 163],
		bank: "#e0c595",
		path: "#c29467",
		width: 1.8,
		density: 0.09,
		flora: ["bunchgrass", "bunchgrass", "scrub", "pebbles", "boulder"],
	},
} as const;
export const lights = {
	sunrise: "Sunrise",
	morning: "Morning",
	sunset: "Sunset",
	night: "Night",
} as const;
export type Biome = keyof typeof biomes;
export type TimeOfDay = keyof typeof lights;
export const biomeKeys = Object.keys(biomes) as Biome[];
export const lightKeys = Object.keys(lights) as TimeOfDay[];

const lighting = {
	sunrise: [
		[0.97, 0.79, 0.7],
		[26, 15, 22],
	],
	morning: [
		[1, 1, 1],
		[0, 0, 0],
	],
	sunset: [
		[0.85, 0.79, 0.78],
		[16, 14, 17],
	],
	night: [
		[0.3, 0.37, 0.56],
		[11, 18, 35],
	],
} as const;

// Apply a palette change only when the kit changes. Preserve every sprite's alpha and pixel positions.
export function grade(source: HTMLCanvasElement, light: TimeOfDay, shift: readonly number[] = []) {
	const result = surface(source.width);
	result.height = source.height;
	const ctx = result.getContext("2d");
	if (!ctx) {
		return result;
	}
	ctx.drawImage(source, 0, 0);
	const image = ctx.getImageData(0, 0, result.width, result.height);
	const [gain, lift] = lighting[light];
	for (let i = 0; i < image.data.length; i += 4) {
		for (const c of [0, 1, 2] as const) {
			image.data[i + c] = ((image.data[i + c] ?? 0) + (shift[c] ?? 0)) * gain[c] + lift[c];
		}
	}
	ctx.putImageData(image, 0, 0);
	return result;
}
