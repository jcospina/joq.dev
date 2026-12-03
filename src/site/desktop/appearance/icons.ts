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

// Official marks Phosphor does not draw, sized onto Phosphor's 256 grid so they sit beside its glyphs.
const marks: Record<string, string> = {
	"github-mark":
		'<path fill="currentColor" fill-rule="evenodd" transform="translate(28 30) scale(2.04)" d="M48.854 0C21.839 0 0 22 0 49.217c0 21.756 13.993 40.172 33.405 46.69 2.427.49 3.316-1.059 3.316-2.362 0-1.141-.08-5.052-.08-9.127-13.59 2.934-16.42-5.867-16.42-5.867-2.184-5.704-5.42-7.17-5.42-7.17-4.448-3.015.324-3.015.324-3.015 4.934.326 7.523 5.052 7.523 5.052 4.367 7.496 11.404 5.378 14.235 4.074.404-3.178 1.699-5.378 3.074-6.6-10.839-1.141-22.243-5.378-22.243-24.283 0-5.378 1.94-9.778 5.014-13.2-.485-1.222-2.184-6.275.486-13.038 0 0 4.125-1.304 13.426 5.052a46.97 46.97 0 0 1 12.214-1.63c4.125 0 8.33.571 12.213 1.63 9.302-6.356 13.427-5.052 13.427-5.052 2.67 6.763.97 11.816.485 13.038 3.155 3.422 5.015 7.822 5.015 13.2 0 18.905-11.404 23.06-22.324 24.283 1.78 1.548 3.316 4.481 3.316 9.126 0 6.6-.08 11.897-.08 13.526 0 1.304.89 2.853 3.316 2.364 19.412-6.52 33.405-24.935 33.405-46.691C97.707 22 75.788 0 48.854 0z"/>',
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

// Glyphs that Mark draws. Each is served as a file its mask points at, so Mark refuses any other.
export const markIcons = [
	"pen-nib",
	"github-mark",
	"linkedin-logo-fill",
	"list-bullets-bold",
	"arrow-u-up-left-bold",
	"shuffle-bold",
	"download-simple-bold",
	"caret-up-bold",
	"caret-down-bold",
	"check-bold",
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
	const mark = marks[icon];
	if (mark) {
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">${mark}</svg>`;
		const hash = createHash("sha256").update(svg).digest("hex").slice(0, 12);
		return { name: icon, svg, asset: `${icon}.${hash}` };
	}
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
