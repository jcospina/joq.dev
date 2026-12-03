import type { AppModule } from "../types";

export default {
	order: 0,
	frame: "window-about",
	resources: [
		{
			id: "about",
			path: "/about/",
			title: "About me",
			description: "Juan Camilo Ospina. Dad, software engineer, home baker, gamer.",
			icon: "about",
			launcher: true,
		},
	],
} satisfies AppModule;
