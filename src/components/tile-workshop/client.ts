import { enableFamilies, showAtlas, showLightStudy } from "./atlas";
import { type Biome, biomes, lights, type TimeOfDay } from "./climate";
import { makeKit } from "./kit";
import { enablePan } from "./pan";
import { drawCube } from "./scenery";
import { type Material, TILE } from "./tiles";
import { drawWorld, type Enabled, type WorkshopState } from "./world";

function materialSelection(buttons: HTMLButtonElement[]) {
	const enabled: Enabled = { grass: [], water: [], wood: [], brick: [] };
	let count = 0;
	for (const b of buttons) {
		if (b.getAttribute("aria-pressed") === "true") {
			enabled[b.dataset.material as Material].push(Number(b.dataset.variant));
			count++;
		}
	}
	for (const b of buttons) {
		const last =
			enabled[b.dataset.material as Material].length === 1 &&
			b.getAttribute("aria-pressed") === "true";
		b.setAttribute("aria-disabled", String(last));
		b.title = last
			? "Keep at least one variant per material"
			: (b.getAttribute("aria-label") ?? "");
	}
	const active = document.querySelector("#active-count");
	if (active) {
		active.textContent = String(count);
	}
	return enabled;
}

function enableMapControls(state: Pick<WorkshopState, "grid" | "size">, render: () => void) {
	const overview = document.querySelector<HTMLButtonElement>("#overview");
	overview?.addEventListener("click", () => {
		const active = state.size === TILE;
		state.size = active ? TILE / 2 : TILE;
		overview.setAttribute("aria-pressed", String(active));
		render();
	});
	const grid = document.querySelector<HTMLButtonElement>("#grid");
	grid?.addEventListener("click", () => {
		state.grid = !state.grid;
		grid.setAttribute("aria-pressed", String(state.grid));
		render();
	});
}

function setupPreview(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
	const state: WorkshopState = {
		size: TILE,
		x: 3,
		y: 0,
		seed: 427,
		grid: false,
		biome: "meadow",
		light: "morning",
	};
	const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>(".variant"));
	let kit = makeKit(state.biome, state.light);
	let enabled = materialSelection(buttons);
	const render = () => drawWorld(ctx, state, kit, enabled);
	const refresh = () => {
		showAtlas(kit, enabled);
		canvas.setAttribute(
			"aria-label",
			`${biomes[state.biome].label} in ${lights[state.light].toLowerCase()} light with a cottage, two river crossings, and player`,
		);
		render();
	};
	const climate = () => {
		kit = makeKit(state.biome, state.light);
		refresh();
	};
	for (const b of buttons) {
		b.addEventListener("click", () => {
			if (b.getAttribute("aria-disabled") === "true") {
				return;
			}
			b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"));
			enabled = materialSelection(buttons);
			refresh();
		});
	}
	const biome = document.querySelector<HTMLSelectElement>("#biome");
	biome?.addEventListener("change", () => {
		state.biome = biome.value as Biome;
		showLightStudy(state.biome);
		climate();
	});
	for (const input of document.querySelectorAll<HTMLInputElement>('[name="light"]')) {
		input.addEventListener("change", () => {
			state.light = input.value as TimeOfDay;
			climate();
		});
	}
	enableMapControls(state, render);
	document.querySelector("#reroll")?.addEventListener("click", () => {
		state.x = 3;
		state.y = 0;
		state.seed = (state.seed + 1 + Math.floor(Math.random() * 9999)) % 10000;
		const seed = document.querySelector("#seed");
		if (seed) {
			seed.textContent = String(state.seed).padStart(4, "0");
		}
		render();
	});
	enablePan(canvas, state, render);
	new ResizeObserver(() => {
		canvas.width = canvas.clientWidth;
		canvas.height = canvas.clientHeight;
		render();
	}).observe(canvas);
	showLightStudy(state.biome);
	refresh();
}
export function initWorkshop() {
	const canvas = document.querySelector<HTMLCanvasElement>("#world");
	const ctx = canvas?.getContext("2d");
	if (canvas && ctx) {
		setupPreview(canvas, ctx);
	}
	const cube = document.querySelector<HTMLCanvasElement>("[data-cube]");
	if (cube) {
		drawCube(cube, "grass");
	}
	enableFamilies();
}
