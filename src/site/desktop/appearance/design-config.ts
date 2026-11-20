/* Palette, light and window motion shared by server rendering and the browser.
   CSS materials and component dimensions: styles/desktop/theme.css and the component stylesheets. */
export const amber300 = "#efbd6f";
export const carbon950 = "#171f21";

export const day = { ground: "#d5dee5", sky: "#e4edf4", paper: "#f6f9fc", accent: "#285b8d" };
export const dusk = { ground: "#242b29", paper: "#303934", accent: amber300 };
export const night = { ground: carbon950, paper: "#273435", accent: amber300 };
export const nightPaperLine = "rgb(140.5 142.5 132)";
export const sunset = { at: 0.6, ground: "#70634c", sky: "#908064" } as const;
export const groundStops = [
	{ at: 0, ground: day.ground },
	{ at: 0.35, ground: "#c2ac86" },
	sunset,
	{ at: 1, ground: night.ground },
] as const;
export const lightConfig = {
	transitionMs: 650,
	originOffset: 60,
	boundaryOverscan: 4,
	ink: { day: "#203d57", night: "#f0e5cb", dayMuted: "#435a70", nightMuted: "#e7dbc3" },
};

export const springLift = {
	duration: 560,
	easing: "cubic-bezier(.2,.9,.3,1)",
	startY: 100,
	startScale: 0.78,
	peakY: -12,
	peakScale: 1.025,
	peakOffset: 0.68,
} as const;

export const centeredRetreat = { duration: 150, scale: 0.8 } as const;

export const dockGlassSlide = { duration: 260, easing: "cubic-bezier(.22,.74,.22,1)" } as const;
