/* Palette, light and window motion shared by server rendering and the browser.
   CSS materials and component dimensions: styles/desktop/theme.css and the component stylesheets. */
export const amber300 = "#efbd6f";
export const carbon950 = "#171f21";

export const day = {
	ground: "#d5dee5",
	sky: "#e4edf4",
	paper: "#f6f9fc",
	well: "#e5ecf2",
	highlight: "#edf3f8",
	accent: "#285b8d",
};
export const dusk = {
	ground: "#242b29",
	sky: "#33372e",
	paper: "#303934",
	well: "#26302b",
	highlight: "#303b33",
	accent: amber300,
};
export const night = {
	ground: carbon950,
	sky: "#1d292a",
	paper: "#273435",
	well: "#22302f",
	highlight: "#293636",
	accent: amber300,
};
export const nightLines = {
	ground: "rgb(104 107.5 102)",
	sky: "rgb(115 118.5 110)",
	paper: "rgb(140.5 142.5 132)",
	well: "rgb(131.5 133 120.5)",
	highlight: "rgb(139.5 140.5 128)",
	accent: "rgb(178 129 69.5)",
};
export const sunset = { at: 0.6, ground: "#70634c", sky: "#908064" } as const;
export const skyStops = [
	{ at: 0, ground: day.ground, sky: day.sky },
	{ at: 0.35, ground: "#c2ac86", sky: "#d5ba8c" },
	sunset,
	{ at: 1, ground: night.ground, sky: night.sky },
] as const;
export const lightConfig = {
	transitionMs: 650,
	originOffset: 60,
	boundaryOverscan: 4,
	shadowTravel: 18,
	ink: {
		day: "#203d57",
		night: "#f0e5cb",
		dayMuted: "#435a70",
		nightMuted: "#e7dbc3",
		accentDay: day.paper,
		accentNight: "#282f2b",
	},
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
