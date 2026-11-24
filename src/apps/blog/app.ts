import type { AppModule } from "../types";

export default {
	order: 1,
	resources: [
		{
			id: "blog",
			path: "/blog/",
			title: "Blog",
			description: "Writing and field notes by Juan Camilo Ospina.",
			icon: "writing",
			launcher: true,
			showWindowTitle: false,
		},
	],
} satisfies AppModule;
