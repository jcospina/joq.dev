import type { AppModule } from "../types";

export default {
	order: 2,
	resources: [
		{
			id: "notes",
			path: "/notes/",
			title: "Notes",
			description: "A private scratchpad saved in your browser.",
			icon: "notes",
			launcher: true,
		},
	],
} satisfies AppModule;
