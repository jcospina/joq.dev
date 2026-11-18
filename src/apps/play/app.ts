import type { AppModule } from "../types";

export default {
	order: 3,
	resources: [
		{
			id: "play",
			path: "/play/",
			title: "Play",
			description: "Five minutes. One thing at a time. A small focus timer.",
			icon: "play",
			launcher: true,
		},
		{
			id: "apps",
			path: "/apps/",
			title: "Play",
			description: "A five-minute focus timer.",
			icon: "play",
		},
	],
} satisfies AppModule;
