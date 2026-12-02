import { query } from "../../../site/dom";
import type { Point } from "../../../site/geometry";
import { readWallpaper, setWallpaper, type Wallpaper } from "../../../site/wallpaper/live";
import { palettes } from "../../../site/wallpaper/palettes";
import { colorMix, type Settings } from "../../../site/wallpaper/settings";
import { type ChartView, paintChart } from "../charts/chart";
import { bindChart } from "../charts/gestures";
import { saveWallpaper } from "../export/export";
import { type Chart, charts, type InkChannel, inkChannels, limits, type Pair } from "./controls";

interface Session {
	art: Wallpaper;
	undo: Wallpaper[];
	featured: Chart["id"];
	pairs: Map<Chart["id"], number>;
}
function session(canvas: HTMLCanvasElement): Session {
	return { art: readWallpaper(canvas), undo: [], featured: charts[0].id, pairs: new Map() };
}
const sessions = new WeakMap<HTMLCanvasElement, Session>();

export class Studio {
	readonly signal = new AbortController();
	readonly state: Session;
	readonly canvas: HTMLCanvasElement;
	readonly surface: HTMLElement;
	readonly resize: ResizeObserver;
	readonly maps: Array<{
		canvas: HTMLCanvasElement;
		button: HTMLButtonElement;
		view: () => ChartView;
	}> = [];
	frame = 0;
	constructor(readonly node: HTMLElement) {
		const world = node.closest<HTMLElement>(".world");
		if (!world) {
			throw new Error("Wallpaper studio requires a desktop");
		}
		this.canvas = query("[data-default-wallpaper]", world);
		this.state = sessions.get(this.canvas) ?? session(this.canvas);
		sessions.set(this.canvas, this.state);
		this.surface = query(".atlas-studio", node);
		this.resize = new ResizeObserver(() => this.schedule());
		try {
			this.mount();
		} catch (error) {
			this.destroy();
			throw error;
		}
	}
	private mount() {
		this.bindCharts();
		this.surface.addEventListener(
			"click",
			(e) => {
				const button = e.target instanceof Element ? e.target.closest("button") : null;
				if (button) {
					this.click(button);
				}
			},
			{ signal: this.signal.signal },
		);
		this.featureChart();
		this.refresh();
	}
	bindCharts() {
		for (const chart of charts) {
			const group = query(`[data-group="${chart.id}"]`, this.node);
			const select = query<HTMLSelectElement>("[data-pair-choice]", group);
			select.selectedIndex = this.state.pairs.get(chart.id) ?? 0;
			const view = (): ChartView => {
				const pair = chart.pairs[select.selectedIndex];
				if (!pair) {
					throw new Error("Missing wallpaper chart parameters");
				}
				return { chart, pair, ...this.state.art };
			};
			select.addEventListener(
				"change",
				() => {
					this.state.pairs.set(chart.id, select.selectedIndex);
					this.schedule();
				},
				{ signal: this.signal.signal },
			);
			const button = query<HTMLButtonElement>("[data-map]", group);
			const canvas = query<HTMLCanvasElement>("canvas", button);
			this.maps.push({ canvas, button, view });
			this.resize.observe(button);
			let firstMove = false;
			bindChart(
				button,
				{
					view,
					begin: () => {
						firstMove = true;
					},
					move: (p) => {
						if (this.move(view().pair, p, firstMove)) {
							firstMove = false;
						}
					},
				},
				this.signal.signal,
			);
		}
	}
	featureChart() {
		for (const group of this.surface.querySelectorAll<HTMLElement>("[data-group]")) {
			const featured = group.dataset.group === this.state.featured;
			group.toggleAttribute("data-featured", featured);
			query("[data-promote]", group).setAttribute("aria-pressed", String(featured));
		}
	}
	remember() {
		const { undo, art } = this.state;
		if (undo.at(-1) !== art) {
			undo.push(art);
			if (undo.length > 80) {
				undo.shift();
			}
		}
	}
	apply(art: Wallpaper) {
		this.state.art = art;
		setWallpaper(this.canvas, art);
		this.refresh();
	}
	update(patch: Partial<Settings>) {
		this.apply({ ...this.state.art, settings: { ...this.state.art.settings, ...patch } });
	}
	move(pair: Pair, p: Point, first: boolean) {
		const value = (axis: "x" | "y") => {
			const k = limits.get(pair[axis]);
			return k ? Math.round(k.min + (k.max - k.min) * p[axis]) : 0;
		};
		const x = value("x"),
			y = value("y");
		const art = this.state.art;
		if (art.settings[pair.x] === x && art.settings[pair.y] === y) {
			return false;
		}
		if (first) {
			this.remember();
		}
		this.state.art = { ...art, settings: { ...art.settings, [pair.x]: x, [pair.y]: y } };
		setWallpaper(this.canvas, this.state.art);
		query<HTMLButtonElement>("[data-undo]", this.node).disabled = false;
		this.schedule();
		return true;
	}
	click(button: HTMLButtonElement) {
		const d = button.dataset;
		if (d.promote !== undefined) {
			const chart = charts.find(({ id }) => id === d.promote);
			if (!chart) {
				return;
			}
			this.state.featured = chart.id;
			this.featureChart();
			this.schedule();
		} else if (d.save !== undefined) {
			void this.save(button);
		} else {
			this.edit(button);
		}
	}
	edit(button: HTMLButtonElement) {
		const d = button.dataset;
		const channel = inkChannels.find(({ key }) => key === d.pour);
		if (d.undo !== undefined) {
			this.apply(this.state.undo.pop() ?? this.state.art);
		} else if (d.seed !== undefined) {
			this.remember();
			this.update({ seed: crypto.getRandomValues(new Uint32Array(1))[0] ?? 0 });
		} else if (channel) {
			this.pour(channel.key);
		} else if (d.palette !== undefined) {
			const inks = palettes[Number(d.palette)];
			if (inks && inks.primary !== this.state.art.inks.primary) {
				this.remember();
				this.apply({ ...this.state.art, inks });
			}
		}
	}
	pour(channel: InkChannel) {
		const mix = colorMix(this.state.art.settings);
		this.remember();
		this.update({
			primary: Math.round(((mix.primary + (channel === "primary" ? 0.2 : 0)) / 1.2) * 100),
			secondary: Math.round(((mix.secondary + (channel === "secondary" ? 0.2 : 0)) / 1.2) * 100),
		});
	}
	async save(button: HTMLButtonElement) {
		button.disabled = true;
		try {
			await saveWallpaper(this.canvas, readWallpaper(this.canvas), this.signal.signal);
			if (!this.signal.signal.aborted) {
				this.message("PNG downloaded.");
			}
		} catch {
			if (!this.signal.signal.aborted) {
				this.message("PNG download failed. Try again.", true);
			}
		} finally {
			button.disabled = false;
		}
	}
	message(text: string, error = false) {
		const status = query("[data-status-message]", this.node);
		status.textContent = text;
		status.toggleAttribute("data-error", error);
	}
	refresh() {
		query<HTMLButtonElement>("[data-undo]", this.node).disabled = !this.state.undo.length;
		this.renderInks();
		this.schedule();
	}
	renderInks() {
		const { inks, settings } = this.state.art,
			mix = colorMix(settings);
		const primary = Math.round(mix.primary * 100);
		const secondary = Math.min(100 - primary, Math.round(mix.secondary * 100));
		const accentShare = primary + secondary;
		const shares = { primary, secondary, base: 100 - accentShare };
		const baseColor = inks.base[0] ?? inks.primary;
		const accents = `color-mix(in srgb, ${inks.primary} ${(primary * 100) / (accentShare || 1)}%, ${inks.secondary})`;
		this.surface.style.setProperty(
			"--chart-wash",
			`color-mix(in srgb, ${accents} ${accentShare}%, ${baseColor})`,
		);
		for (const { key } of inkChannels) {
			const color = key === "base" ? baseColor : inks[key];
			const well = query(`[data-pour="${key}"]`, this.node),
				bar = query(`[data-ink-share="${key}"]`, this.node);
			well.style.setProperty("--well", color);
			bar.style.setProperty("--well", color);
			query("output", well).textContent = `${shares[key]}%`;
			bar.style.width = `${shares[key]}%`;
		}
		for (const el of this.node.querySelectorAll<HTMLElement>("[data-palette]")) {
			el.setAttribute(
				"aria-pressed",
				String(palettes[Number(el.dataset.palette)]?.primary === inks.primary),
			);
		}
	}
	schedule() {
		if (this.frame) {
			return;
		}
		this.frame = requestAnimationFrame(() => {
			this.frame = 0;
			for (const map of this.maps) {
				if (!map.canvas.clientWidth) {
					continue;
				}
				const view = map.view();
				const axes = ([view.pair.x, view.pair.y] as const).map((key) => {
					const k = limits.get(key);
					return k ? `${k.label} ${view.settings[key]}${k.unit}` : "";
				});
				map.button.setAttribute(
					"aria-label",
					`${view.chart.name}, ${view.pair.name}. Horizontal ${axes[0]}. Vertical ${axes[1]}. Use arrow keys to move the buoy.`,
				);
				paintChart(map.canvas, view);
			}
		});
	}
	destroy() {
		this.signal.abort();
		this.resize.disconnect();
		cancelAnimationFrame(this.frame);
	}
}
