import type { Biome, TimeOfDay } from "./climate";
import { grassSet, type Kit } from "./kit";
import type { Building, Prop } from "./pieces";
import { type Material, TILE } from "./tiles";
import type { Enabled } from "./world";

function paint(target: HTMLCanvasElement, art: HTMLCanvasElement) {
	target.width = art.width;
	target.height = art.height;
	target.getContext("2d")?.drawImage(art, 0, 0);
}

export function showLightStudy(biome: Biome) {
	for (const strip of document.querySelectorAll<HTMLCanvasElement>("[data-strip]")) {
		const tiles = grassSet(biome, strip.dataset.strip as TimeOfDay);
		const ctx = strip.getContext("2d");
		for (let x = 0; x < strip.width; x += tiles.length * TILE) {
			tiles.forEach((tile, i) => {
				ctx?.drawImage(tile, x + i * TILE, 0);
			});
		}
	}
}

function buildingMaterial(key: Building): Material {
	return ["roof", "ridge", "eave"].includes(key) ? "brick" : "wood";
}
function atlasArt(family: string, key: string, kit: Kit, enabled: Enabled) {
	const grass = enabled.grass[0] ?? 0;
	const water = enabled.water[0] ?? 0;
	switch (family) {
		case "shore":
			return kit.shores[Number(key)]?.[grass]?.[water];
		case "road":
			return kit.roads[Number(key)];
		case "prop":
			return kit.props[key as Prop];
		case "building":
			return kit.buildings[key as Building][enabled[buildingMaterial(key as Building)][0] ?? 0];
		default:
			return undefined;
	}
}

export function showAtlas(kit: Kit, enabled: Enabled) {
	for (const canvas of document.querySelectorAll<HTMLCanvasElement>("canvas[data-family]")) {
		const family = canvas.dataset.family ?? "";
		const art = atlasArt(family, canvas.dataset.key ?? "", kit, enabled);
		if (!art) {
			continue;
		}
		paint(canvas, art);
		canvas.style.width = `${art.width * 2}px`;
		const label = canvas.closest("figure")?.querySelector("[data-dim]");
		if (label) {
			label.textContent = `${art.width} × ${art.height}`;
		}
	}
	showMaterials(kit);
}

function showMaterials(kit: Kit) {
	for (const button of document.querySelectorAll<HTMLButtonElement>(".variant")) {
		const canvas = button.querySelector("canvas");
		const art = kit.base[button.dataset.material as Material][Number(button.dataset.variant)];
		if (canvas && art) {
			paint(canvas, art);
		}
	}
}

export function enableFamilies() {
	for (const radio of document.querySelectorAll<HTMLInputElement>('[name="family"]')) {
		radio.addEventListener("change", () => {
			for (const panel of document.querySelectorAll<HTMLElement>("[data-panel]")) {
				panel.hidden = panel.dataset.panel !== radio.value;
			}
		});
	}
}
