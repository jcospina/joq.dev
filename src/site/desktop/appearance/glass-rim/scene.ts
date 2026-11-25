import { lightConfig } from "../../../appearance/light-config";

/**
 * The desktop and the rim's own light, read from the same tokens the CSS uses: the sky
 * gradient behind the wallpaper (.world in DesktopLayout.css), the wallpaper's day/night
 * treatment (.desktop-wallpaper) and the --rim-* tint and light layers.
 *
 * Reading is split by how often it changes. The light (sky, wallpaper treatment, tint) changes
 * with the daylight slider; the glass (light layers) is fixed by the rim's tokens.
 */
export type Rgb = [number, number, number];
export type Rgba = [number, number, number, number];

/** One inset-shadow-like layer of the rim's light. Lengths are CSS px. */
export interface Layer {
	/** Offset toward the light (multiplied by the light direction), or fixed. */
	offset: number;
	blur: number;
	spread: number;
	color: { day: Rgba; night: Rgba };
}

export interface Light {
	origin: number;
	nightRadius: number;
	stops: [number, number, number, number];
	ground: Rgb[];
	wallpaperFx: [number, number, number];
	/** The paper glass is tinted with, by day and by night. */
	paper: { day: Rgb; night: Rgb };
	tint: { day: Rgba; night: Rgba };
}

export interface Glass {
	/** How much paper the clear rim mixes in. */
	rimTint: number;
	sliver: Layer;
	glint: Layer;
	far: Layer;
	cast: Layer;
}

export type Scene = Light & Glass;

const groundTokens = ["--ground-night", "--wallpaper-sunset", "--wallpaper-gold", "--ground-day"];
/** Matches --twilight-span-fraction and --twilight-gold-stop in DesktopLayout.css. */
const twilight = { span: 0.65, gold: 0.45 };

function number(style: CSSStyleDeclaration, name: string) {
	const value = Number.parseFloat(style.getPropertyValue(name));
	return Number.isFinite(value) ? value : 0;
}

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

	resolve(color: string, scheme = "light"): Rgba {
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
export function parseColor(text: string): Rgb | null {
	const value = text.trim();
	const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(value)?.[1];
	if (hex) {
		const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
		return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16) / 255) as Rgb;
	}
	const channels = /^(rgba?|color)\(\s*(srgb\s+)?([^)]*)\)$/i.exec(value);
	const numbers = channels?.[3]?.match(/[\d.]+/g)?.map(Number);
	if (!(channels && numbers && numbers.length >= 3)) {
		return null;
	}
	const scale = channels[1]?.toLowerCase() === "color" ? 1 : 255;
	return numbers.slice(0, 3).map((n) => n / scale) as Rgb;
}

/** Parses `color-mix(in srgb, <colour> N%, transparent)`, the form glass tints take. */
export function parseMix(text: string): Rgba | null {
	// Computed tokens keep the source's line breaks; collapse them first.
	const mix = /^color-mix\(\s*in srgb\s*,\s*(.+?)\s+([\d.]+)%\s*,\s*transparent\s*\)$/i.exec(
		text.replace(/\s+/g, " ").trim(),
	);
	const color = mix?.[1] && parseColor(mix[1]);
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
	const read = (name: string) => {
		const value = Number.parseFloat(token(name));
		return Number.isFinite(value) ? value : 0;
	};
	const light = read("--light-progress");
	const sunset = read("--sunset-progress");
	const warmth = read("--sun-warmth");
	const radius = read("--night-radius");
	const span = Math.max(innerWidth, innerHeight) * twilight.span * warmth || 0;
	const strandNight = Math.max(0, (light - sunset) / (1 - sunset || 1));
	// Tokens are plain colours; the probe is only a fallback for other syntaxes.
	const rgb = (name: string) =>
		parseColor(token(name)) ?? (probe.resolve(`var(${name})`).slice(0, 3) as Rgb);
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
	const layer = (name: string): Layer => {
		const token = `var(--rim-${name})`;
		return {
			offset: number(style, `--rim-${name}-offset`),
			blur: number(style, `--rim-${name}-blur`),
			spread: number(style, `--rim-${name}-spread`) || number(style, `--rim-${name}-width`),
			color: { day: probe.resolve(token, "light"), night: probe.resolve(token, "dark") },
		};
	};
	return {
		rimTint: number(style, "--rim-tint") / 100,
		sliver: layer("sliver"),
		glint: layer("glint"),
		far: layer("far"),
		cast: layer("cast"),
	};
}
