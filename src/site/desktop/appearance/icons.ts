// Build-only. App manifests can use a Phosphor name directly or a desktop role.
import { createHash } from "node:crypto";
import { icons } from "@iconify-json/ph";

const roles: Record<string, string> = {
	about: "user-circle",
	writing: "pen-nib",
	document: "file-text",
	apps: "squares-four",
	"portrait-solid": "user-circle",
	"book-solid": "pen-nib",
};

export const systemIcons = [
	"document",
	"sliders-horizontal",
	"caret-down",
	"sun",
	"moon",
	"arrows-out-simple",
	"x",
];

export function phosphorIcon(role: string) {
	const name = `${(roles[role] ?? role).replace(/-duotone$/, "")}-duotone`;
	const glyph = icons.icons[name] ?? icons.icons[icons.aliases?.[name]?.parent ?? ""];
	if (!glyph) {
		throw new Error(`Unknown Phosphor Duotone icon: ${role}`);
	}
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${glyph.width ?? icons.width} ${glyph.height ?? icons.height}">${glyph.body}</svg>`;
	const hash = createHash("sha256").update(svg).digest("hex").slice(0, 12);
	return { name, svg, asset: `${name}.${hash}` };
}
