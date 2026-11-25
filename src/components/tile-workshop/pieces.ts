import { rockSprite, treeSprite } from "./scenery";
import { noise, surface, TILE } from "./tiles";

export const propNames = {
	oak: "Broadleaf oak",
	pine: "Spruce",
	willow: "Marsh willow",
	sapling: "Sapling",
	reeds: "Cattails",
	bunchgrass: "Bunchgrass",
	scrub: "Dry scrub",
	flowers: "Wildflowers",
	boulder: "Boulder",
	moss: "Mossy rock",
	pebbles: "Pebbles",
	player: "Player",
} as const;
export const buildingNames = {
	wall: "Timber wall",
	roof: "Roof field",
	ridge: "Ridge cap",
	eave: "Roof eave",
	chimney: "Chimney",
	window: "Paned window",
	shutter: "Shuttered window",
	closed: "Closed door",
	open: "Open door",
	deck: "Bridge deck",
	rail: "Bridge rail",
} as const;
export type Prop = keyof typeof propNames;
export type Building = keyof typeof buildingNames;

const ink: Record<string, string> = {
	k: "#493f3c",
	o: "#72533d",
	b: "#a4714b",
	l: "#d69c66",
	h: "#edc88b",
	m: "#95846b",
	r: "#a65948",
	t: "#d78b65",
	c: "#627f83",
	a: "#9cc3bc",
	g: "#547743",
	s: "#739553",
	v: "#96ad5d",
	y: "#e8cb72",
	w: "#f4e6bc",
	d: "#455364",
	u: "#5e8593",
	p: "#e0ad85",
};

function stamp(rows: string[], offset = 0) {
	const canvas = surface(TILE);
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		return canvas;
	}
	ctx.scale(TILE / 16, TILE / 16);
	rows.forEach((row, y) => {
		Array.from(row).forEach((mark, x) => {
			const color = ink[mark];
			if (color) {
				ctx.fillStyle = color;
				ctx.fillRect(x, y + offset, 1, 1);
			}
		});
	});
	return canvas;
}

const drawings = {
	window: [
		"...oooooooooo",
		"...ohhhhhhhho",
		"...okccakcaao",
		"...okcaakcaao",
		"...okkkkkkkko",
		"...okccakcaao",
		"...okccckccao",
		"...ohhhhhhhho",
		"..obbbbbbbbbbo",
	],
	shutter: [
		".ooobbbbbbbbooo",
		".olokhhhhhhkolo",
		".obokcaakcckobo",
		".olokcaakcckolo",
		".obokkkkkkkkobo",
		".olokccakcakolo",
		".obokccakcakobo",
		".ooobhhhhhbbooo",
		"..oooooooooooo",
	],
	closed: [
		".....oooooo",
		"....ohhhhhho",
		"...ohllllllho",
		"...ohlbblblho",
		"...ohlbblblho",
		"...ohbbbbbbho",
		"...ohlbblblho",
		"...ohlbblbyho",
		"...ohlbblblho",
		"...ohlbblblho",
		"...ohlbblblho",
		"...ohbbbbbbho",
		"...okkkkkkkko",
		"..mmmmmmmmmmmm",
	],
	open: [
		".....oooooo",
		"....ohhhhhho",
		"...ohkkkkkkho",
		"...ohlbkkkkho",
		"...ohlbbkkkho",
		"...ohlbbkkkho",
		"...ohlbbkkkho",
		"...ohlybkkkho",
		"...ohlbbkkkho",
		"...ohlbbkkkho",
		"...ohlbbkkkho",
		"...ohbbkkkkho",
		"...okkkkkkkko",
		"..mmmmmmmmmmmm",
	],
	chimney: [
		".....ooooooo",
		".....lttttrr",
		"......trrrr",
		"......rrtrr",
		"......tttrr",
		"......rtrrr",
		"......rrrro",
	],
	rail: [
		"oo............oo",
		"hl............hl",
		"hhhhhhhhhhhhhhhh",
		"bbbbbbbbbbbbbbbb",
		"oo............oo",
		"oo............oo",
	],
	player: [
		"......kkk",
		".....krrrk",
		"....krrrrrk",
		".....opppk",
		".....oppkk",
		"....rrrrrrk",
		"...kurrruupk",
		"...puuuuuup",
		"...pduuuudp",
		"....dubbbd",
		"....duuuud",
		".....dddd",
		".....do.od",
		"....koo.ook",
	],
	reeds: [
		"..........o",
		"....o.....b",
		"....b..o..b",
		"....b..b..s",
		"....s..b..s",
		".v..s..s..s.v",
		"..v.s..s.gs.v",
		"...vsg.s.gs.v",
		"...gs.gsgsgv",
		"....ggssgsg",
		".....ggggg",
	],
	bunchgrass: [
		".....y.......y",
		"..y..v...y..v",
		"...v.v...v..v",
		"...vy.s..v.v",
		"....v.s.vsv..y",
		"..y..vs.vsg.v",
		"...v.vsgsgvv",
		"....vssgssv",
		".....gggsg",
		"......ggg",
	],
	scrub: [
		"...ss...vv",
		"..svvssvsvv",
		"...gsbsgss..ss",
		"....gboog..svv",
		".....obob.gs",
		"..vv..oboog",
		"..gsoobob",
		"......obo",
		".....oooo",
	],
	flowers: [
		"...w........y",
		"..wyw..y...ywy",
		"...w..ywy...y",
		"...s...y..v.s",
		"...sv..s..svs",
		"....gsssv..g",
		".....ggg",
	],
	pebbles: [
		"....aa",
		"...ammc....aa",
		"...mmcc...amcc",
		"....cc....mmcc",
		"...........cc",
		"..aa",
		"..mcc..ammc",
		"...c....mcc",
	],
} as const;

type StampName = keyof typeof drawings;
function motif(name: StampName, bottom: number) {
	return stamp([...drawings[name]], bottom - drawings[name].length);
}

export function propSprite(name: Prop) {
	switch (name) {
		case "pine":
			return treeSprite(3 * TILE, true, 23);
		case "oak":
			return treeSprite(2 * TILE, false, 9);
		case "sapling":
			return treeSprite(TILE, false, 19);
		case "willow":
			return willow();
		case "boulder":
			return rockSprite(TILE);
		case "moss":
			return mossRock();
		default:
			return motif(name, 16);
	}
}

function willow() {
	const art = treeSprite(2 * TILE, false, 76);
	const ctx = art.getContext("2d");
	if (!ctx) {
		return art;
	}
	ctx.scale(art.width / 32, art.height / 32);
	for (let x = 5; x < 28; x += 2) {
		const y = 13 + Math.round(noise(x, 4, 7) * 5);
		ctx.fillStyle = x % 4 === 1 ? "#5c8959" : "#78995b";
		ctx.fillRect(x, y, 2, 5 + Math.round(noise(x, 3, 7) * 5));
	}
	return art;
}

function mossRock() {
	const art = rockSprite(TILE);
	const ctx = art.getContext("2d");
	if (ctx) {
		ctx.scale(TILE / 16, TILE / 16);
		ctx.fillStyle = "#75954d";
		ctx.fillRect(4, 6, 7, 2);
		ctx.fillRect(6, 5, 4, 1);
		ctx.fillStyle = "#a5b86c";
		ctx.fillRect(5, 6, 3, 1);
		ctx.fillStyle = "#526f48";
		ctx.fillRect(4, 8, 2, 2);
	}
	return art;
}

export function buildingPiece(name: Building, wood: HTMLCanvasElement, brick: HTMLCanvasElement) {
	if (name in drawings) {
		const bottom = { window: 13, shutter: 13, closed: 16, open: 16, chimney: 16, rail: 6 } as const;
		const key = name as keyof typeof bottom;
		return motif(key, bottom[key]);
	}
	const art = surface(TILE);
	const ctx = art.getContext("2d");
	if (!ctx) {
		return art;
	}
	ctx.drawImage(name === "wall" || name === "deck" ? wood : brick, 0, 0);
	ctx.scale(TILE / 16, TILE / 16);
	detailStructure(ctx, name);
	return art;
}

function detailStructure(ctx: CanvasRenderingContext2D, name: Building) {
	ctx.fillStyle = "#764f40";
	if (name === "wall") {
		ctx.fillRect(0, 0, 2, 16);
		ctx.fillRect(0, 14, 16, 2);
		ctx.fillStyle = "#d5a575";
		ctx.fillRect(2, 1, 1, 13);
	}
	if (name === "ridge") {
		ctx.fillRect(0, 3, 16, 1);
		ctx.fillStyle = "#eca87b";
		ctx.fillRect(0, 0, 16, 2);
	}
	if (name === "eave") {
		ctx.fillRect(0, 13, 16, 3);
		ctx.fillStyle = "#a67350";
		ctx.fillRect(0, 13, 16, 1);
	}
	if (name === "deck") {
		for (const x of [1, 14]) {
			for (const y of [2, 6, 10, 14]) {
				ctx.fillRect(x, y, 1, 1);
			}
		}
	}
}
