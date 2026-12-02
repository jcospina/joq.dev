import { type Biome, biomes, grade, type TimeOfDay } from "./climate";
import { composeShore, roadNames, roadTile, shoreLayers, shoreNames } from "./connections";
import {
	type Building,
	buildingNames,
	buildingPiece,
	type Prop,
	propNames,
	propSprite,
} from "./pieces";
import { createTile, type Material, materials, TILE } from "./tiles";

function namedSet<K extends string, V>(names: Record<K, unknown>, make: (name: K) => V) {
	return Object.fromEntries(
		(Object.keys(names) as K[]).map((name) => [name, make(name)]),
	) as Record<K, V>;
}

export function groundShift(biome: Biome, material: "grass" | "water") {
	const base = material === "grass" ? [153, 191, 96] : [80, 169, 180];
	const color = material === "grass" ? biomes[biome].ground : biomes[biome].water;
	return color.map((value, i) => value - (base[i] ?? 0));
}

export function grassSet(biome: Biome, light: TimeOfDay) {
	return materials.grass.map((_, i) =>
		grade(createTile("grass", i, TILE), light, groundShift(biome, "grass")),
	);
}

export function makeKit(biome: Biome, light: TimeOfDay) {
	const raw = namedSet(materials, (material: Material) =>
		materials[material].map((_, i) => createTile(material, i, TILE)),
	);
	const base = namedSet(materials, (material: Material) => {
		const shift = material === "grass" || material === "water" ? groundShift(biome, material) : [];
		return raw[material].map((tile) => grade(tile, light, shift));
	});
	const props = namedSet(propNames, (name: Prop) => grade(propSprite(name), light));
	const buildings = namedSet(buildingNames, (name: Building) =>
		raw.wood.map((wood, i) => grade(buildingPiece(name, wood, raw.brick[i] ?? wood), light)),
	);
	const roads = roadNames.map((_, i) => grade(roadTile(i, biome), light));
	const shores = shoreNames.map((_, mask) => {
		const layers = shoreLayers(mask, biome);
		layers.rim = grade(layers.rim, light);
		return base.grass.map((land) => base.water.map((water) => composeShore(land, water, layers)));
	});
	return { base, props, buildings, roads, shores };
}
export type Kit = ReturnType<typeof makeKit>;
