import type { AppModule } from "../types";

export default {
	order: 0,
	resources: [
		{
			id: "about",
			path: "/about/",
			title: "About me",
			description: "Juan Camilo Ospina. I build software. I write to think.",
			icon: "about",
			launcher: true,
		},
	],
} satisfies AppModule;
