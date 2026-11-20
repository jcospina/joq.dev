// Build-only. App manifests can use a Phosphor name directly or a desktop role.
import { createHash } from "node:crypto";
import { icons } from "@iconify-json/ph";

const roles: Record<string, string> = {
	about: "user-circle",
	writing: "book-bookmark",
	document: "file-text",
	apps: "squares-four",
	"portrait-solid": "user-circle",
	"book-solid": "pen-nib",
};

export const loadErrorIcon = "warning-circle";

const windowIcons = [loadErrorIcon, "arrows-out-simple-bold", "arrows-in-simple-bold", "x-bold"];

export const systemIcons = [
	...windowIcons,
	"document",
	"sliders-horizontal",
	"sun-fill",
	"moon-fill",
];

// Window chrome must work when the window HTML is available offline.
export const windowIconMasks = Object.fromEntries(
	windowIcons.map((name) => [
		`--icon-${name}`,
		`url("data:image/svg+xml,${encodeURIComponent(phosphorIcon(name).svg)}")`,
	]),
);

export function phosphorIcon(role: string) {
	const icon = roles[role] ?? role;
	const name = /-(bold|duotone|fill|regular)$/.test(icon)
		? icon.replace(/-regular$/, "")
		: `${icon}-duotone`;
	const glyph = icons.icons[name] ?? icons.icons[icons.aliases?.[name]?.parent ?? ""];
	if (!glyph) {
		throw new Error(`Unknown Phosphor icon: ${role}`);
	}
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${glyph.width ?? icons.width} ${glyph.height ?? icons.height}">${glyph.body}</svg>`;
	const hash = createHash("sha256").update(svg).digest("hex").slice(0, 12);
	return { name, svg, asset: `${name}.${hash}` };
}
