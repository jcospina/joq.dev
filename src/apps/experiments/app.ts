import type { AppModule } from "../types";

export default {
	order: 2,
	frame: "window-experiments",
	resources: [
		{
			id: "experiments",
			path: "/experiments/",
			title: "Experiments",
			description: "Small utilities to try on Juan’s desktop.",
			icon: "flask",
			launcher: true,
			showWindowTitle: false,
		},
	],
} satisfies AppModule;
