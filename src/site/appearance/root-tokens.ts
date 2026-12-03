// Build-only. The root tokens every desktop page starts from, written as a stylesheet so they cost the
// page's HTML nothing: root-tokens-plugin.ts serves this as virtual:root-tokens.css, bundled with the
// layout's styles. The startup script marks a visitor's saved night with data-initial-light before
// any sheet applies, and the light controller takes over inline on .world once it mounts.
import { minimumWindowSize } from "../../lib/desktop/core/model";
import { windowIconMasks } from "../desktop/appearance/icons";
import { lightConfig } from "./light-config";
import { paletteAt } from "./palette";
import { amber300, carbon950, night, sunset } from "./palette-colors";

const declarations = (values: Record<string, string | number>) =>
	Object.entries(values)
		.map(([name, value]) => `${name}:${value}`)
		.join(";");

const tokens = {
	...Object.fromEntries(Object.entries(paletteAt(0)).map(([key, color]) => [`--${key}`, color])),
	...windowIconMasks,
	"--light-origin": `${-lightConfig.originOffset}px`,
	"--window-min-width": `${minimumWindowSize.width}px`,
	"--window-min-height": `${minimumWindowSize.height}px`,
	"--palette-amber-300": amber300,
	"--palette-carbon-950": carbon950,
	"--palette-night-paper": night.paper,
	"--sky-sunset": sunset.sky,
	"--sunset-progress": sunset.at,
	// The settled radius illumination.ts writes: no night at full day, past every corner at full night.
	"--night-radius": "-2px",
};

const nightStart = { "--ground-night": night.ground, "--night-radius": "1000000px" };

export const rootTokensCss = `:root{${declarations(tokens)}}:root[data-initial-light="100"]{${declarations(nightStart)}}`;
