import type { AppModule } from "../types";

export default {
	order: 1,
	resources: [
		{
			id: "writing",
			path: "/blog/",
			title: "Writing",
			description: "Writing and field notes by Juan Camilo Ospina.",
			icon: "writing",
			launcher: true,
		},
	],
} satisfies AppModule;
