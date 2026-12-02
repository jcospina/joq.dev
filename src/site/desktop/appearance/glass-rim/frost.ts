import type { Frost } from "./types";

/**
 * Blurred wallpaper copies for faces the GPU draws whole; canvas filters blur like backdrop-filter.
 * They are made at reduced size, and only when the wallpaper or the face's blur changes.
 */
const cache = new Map<string, Frost>();

export const blursCanvases = (() => {
	const context = document.createElement("canvas").getContext("2d");
	return Boolean(context && "filter" in context);
})();

function blurred(source: HTMLCanvasElement, sigma: number) {
	// Shrink so the blur spans about four texels; it is the same Gaussian at a lower cost.
	const shrink = Math.max(1, Math.min(8, Math.floor(sigma / 4)));
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(source.width / shrink));
	canvas.height = Math.max(1, Math.round(source.height / shrink));
	const context = canvas.getContext("2d");
	if (context) {
		context.filter = `blur(${sigma / shrink}px)`;
		context.drawImage(source, 0, 0, canvas.width, canvas.height);
	}
	return canvas;
}

/** Copies blurred by a third of the face's blur and by all of it, in wallpaper texels. */
export function frostFor(
	source: HTMLCanvasElement,
	version: number,
	blur: number,
	texelScale: number,
) {
	const key = `${version}|${blur}`;
	const known = cache.get(key);
	if (known) {
		return known;
	}
	for (const old of cache.keys()) {
		if (!old.startsWith(`${version}|`)) {
			cache.delete(old);
		}
	}
	const sigmas: [number, number] = [blur / 3, blur];
	const frost = {
		a: blurred(source, sigmas[0] * texelScale),
		b: blurred(source, sigmas[1] * texelScale),
		sigmas,
	};
	cache.set(key, frost);
	return frost;
}
