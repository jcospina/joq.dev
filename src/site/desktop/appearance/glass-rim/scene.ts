import { lightConfig } from "../../../appearance/light-config";
import { cssNumber } from "./css-number";
import type { Glass, Layer, Light, UnitRgb, UnitRgba } from "./types";

/**
 * The desktop and the rim's light, read from the CSS tokens. The light (sky, wallpaper, tint) changes
 * with the theme switch; the glass (light layers) is fixed by the --rim-* tokens.
 */

const groundTokens = ["--ground-night", "--wallpaper-sunset", "--wallpaper-gold", "--ground-day"];
/** Matches --twilight-span-fraction and --twilight-gold-stop in DesktopLayout.css. */
const twilight = { span: 0.65, gold: 0.45 };

const withoutAlpha = ([r, g, b]: UnitRgba): UnitRgb => [r, g, b];

/**
 * Resolves CSS colours (any syntax, tokens included) through one hidden element inside the
 * desktop, so it inherits the same tokens. Observers skip it by its data attribute.
 */
export class Probe {
	readonly el = document.createElement("span");

	constructor(world: HTMLElement) {
		this.el.hidden = true;
		this.el.dataset.glassProbe = "";
		world.append(this.el);
	}

	resolve(color: string, scheme = "light"): UnitRgba {
		this.el.style.colorScheme = scheme;
		this.el.style.color = color;
		const value = getComputedStyle(this.el).color;
		const [r = 0, g = 0, b = 0, a = 1] = value.match(/[\d.]+/g)?.map(Number) ?? [];
		// color(srgb r g b / a) serialises 0–1 channels; rgb() serialises 0–255.
		const scale = value.startsWith("color(") ? 1 : 255;
		return [r / scale, g / scale, b / scale, a];
	}

	remove() {
		this.el.remove();
	}
}

/**
 * Parses the plain colour forms the palette writes (#rgb, #rrggbb, rgb(), color(srgb ...))
 * straight from a computed token, so following the light needs no style recalculation.
 */
export function parseUnitRgb(text: string): UnitRgb | null {
	const value = text.trim();
	const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(value)?.[1];
	if (hex) {
		const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
		const channel = (i: number) => Number.parseInt(full.slice(i, i + 2), 16) / 255;
		return [channel(0), channel(2), channel(4)];
	}
	const channels = /^(rgba?|color)\(\s*(srgb\s+)?([^)]*)\)$/i.exec(value);
	const numbers = channels?.[3]?.match(/[\d.]+/g)?.map(Number);
	if (!(channels && numbers && numbers.length >= 3)) {
		return null;
	}
	const scale = channels[1]?.toLowerCase() === "color" ? 1 : 255;
	const [r = 0, g = 0, b = 0] = numbers;
	return [r / scale, g / scale, b / scale];
}

/** Parses `color-mix(in srgb, <colour> N%, transparent)`, the form glass tints take. */
export function parseMix(text: string): UnitRgba | null {
	// Computed tokens keep the source's line breaks; collapse them first.
	const mix = /^color-mix\(\s*in srgb\s*,\s*(.+?)\s+([\d.]+)%\s*,\s*transparent\s*\)$/i.exec(
		text.replace(/\s+/g, " ").trim(),
	);
	const color = mix?.[1] && parseUnitRgb(mix[1]);
	return color && mix?.[2] ? [...color, Number(mix[2]) / 100] : null;
}

/**
 * Reads a token where the light controller writes it, inline on the desktop or the theme root,
 * and only falls back to the cascade when it is missing. Inline reads need no style pass.
 */
function tokens(world: HTMLElement) {
	const html = document.documentElement;
	let cascade: CSSStyleDeclaration | null = null;
	return (name: string) => {
		const inline = world.style.getPropertyValue(name) || html.style.getPropertyValue(name);
		if (inline) {
			return inline;
		}
		cascade ??= getComputedStyle(world);
		return cascade.getPropertyValue(name);
	};
}

export function readLight(world: HTMLElement, probe: Probe, rimTint: number): Light {
	const token = tokens(world);
	const read = (name: string) => cssNumber(token(name));
	const light = read("--light-progress");
	const sunset = read("--sunset-progress");
	const warmth = read("--sun-warmth");
	const radius = read("--night-radius");
	const span = Math.max(innerWidth, innerHeight) * twilight.span * warmth || 0;
	const strandNight = Math.max(0, (light - sunset) / (1 - sunset || 1));
	// Tokens are plain colours; the probe is only a fallback for other syntaxes.
	const rgb = (name: string) =>
		parseUnitRgb(token(name)) ?? withoutAlpha(probe.resolve(`var(${name})`));
	const paper = { day: rgb("--paper-day"), night: rgb("--paper-night") };
	return {
		origin: -lightConfig.originOffset,
		nightRadius: radius,
		stops: [radius - span, radius, radius + twilight.gold * span, radius + span],
		ground: groundTokens.map(rgb),
		wallpaperFx: [warmth, 0.94 * strandNight, 1 - 0.84 * light + 0.84 * strandNight],
		paper,
		tint: { day: [...paper.day, rimTint], night: [...paper.night, rimTint] },
	};
}

export function readGlass(world: HTMLElement, probe: Probe): Glass {
	const style = getComputedStyle(world);
	const read = (name: string) => cssNumber(style.getPropertyValue(name));
	const layer = (name: string): Layer => {
		const token = `var(--rim-${name})`;
		return {
			offset: read(`--rim-${name}-offset`),
			blur: read(`--rim-${name}-blur`),
			spread: read(`--rim-${name}-spread`) || read(`--rim-${name}-width`),
			color: { day: probe.resolve(token, "light"), night: probe.resolve(token, "dark") },
		};
	};
	return {
		rimTint: read("--rim-tint") / 100,
		sliver: layer("sliver"),
		glint: layer("glint"),
		far: layer("far"),
		cast: layer("cast"),
	};
}
