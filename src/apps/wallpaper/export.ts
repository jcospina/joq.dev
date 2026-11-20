import { parseColor } from "../../site/desktop/appearance/palette";
import { drawPrint } from "../../site/desktop/wallpaper/draw";
import type { Wallpaper } from "../../site/desktop/wallpaper/live";

type Stop = { at: number; color: string };
function atOrigin(a: Stop, b: Stop) {
	const first = parseColor(a.color),
		last = parseColor(b.color);
	const t = -a.at / (b.at - a.at);
	return `rgb(${first.map((v, i) => v + ((last[i] ?? v) - v) * t).join(" ")})`;
}
// Canvas gradients start at radius zero. CSS also allows a stop behind the origin.
function ground(
	ctx: CanvasRenderingContext2D,
	css: CSSStyleDeclaration,
	size: { width: number; height: number },
) {
	const value = (name: string) => css.getPropertyValue(`--${name}`).trim();
	const origin = Number.parseFloat(value("light-origin"));
	const radius = Number.parseFloat(value("night-radius"));
	const span =
		Number(value("twilight-span-fraction")) *
		Math.max(size.width, size.height) *
		Number(value("sun-warmth"));
	const stops = [
		{ at: radius - span, color: value("ground-night") },
		{ at: radius, color: value("wallpaper-sunset") },
		{ at: radius + Number(value("twilight-gold-stop")) * span, color: value("wallpaper-gold") },
		{ at: radius + span, color: value("ground-day") },
	];
	const end = stops[3];
	if (!end || end.at <= 0) {
		return value("ground-day");
	}
	const gradient = ctx.createRadialGradient(origin, origin, 0, origin, origin, end.at);
	for (const [i, stop] of stops.entries()) {
		if (stop.at < 0) {
			continue;
		}
		const previous = stops[i - 1];
		if (previous && previous.at < 0 && stop.at > 0) {
			gradient.addColorStop(0, atOrigin(previous, stop));
		}
		gradient.addColorStop(stop.at / end.at, stop.color);
	}
	return gradient;
}
export async function saveWallpaper(
	canvas: HTMLCanvasElement,
	art: Wallpaper,
	signal: AbortSignal,
) {
	const world = canvas.parentElement;
	if (!world) {
		return;
	}
	const rect = canvas.getBoundingClientRect();
	const ratio = Math.min(devicePixelRatio, 4096 / Math.max(rect.width, rect.height));
	const strands = document.createElement("canvas");
	drawPrint(strands, art.settings, {
		...art.inks,
		width: rect.width * ratio,
		height: rect.height * ratio,
	});
	const output = document.createElement("canvas");
	output.width = strands.width;
	output.height = strands.height;
	const ctx = output.getContext("2d");
	if (!ctx) {
		throw new Error("PNG canvas unavailable");
	}
	ctx.scale(output.width / rect.width, output.height / rect.height);
	ctx.fillStyle = ground(ctx, getComputedStyle(world), rect);
	ctx.fillRect(0, 0, rect.width, rect.height);
	ctx.resetTransform();
	const style = getComputedStyle(canvas);
	ctx.globalAlpha = Number(style.opacity);
	ctx.filter = style.filter;
	ctx.drawImage(strands, 0, 0);
	const blob = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, "image/png"));
	if (signal.aborted) {
		return;
	}
	if (!blob) {
		throw new Error("PNG encoding failed");
	}
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = `joq-wallpaper-${art.settings.seed}.png`;
	a.click();
	const release = () => {
		clearTimeout(timer);
		URL.revokeObjectURL(url);
		signal.removeEventListener("abort", release);
	};
	const timer = setTimeout(release, 30000);
	signal.addEventListener("abort", release, { once: true });
}
