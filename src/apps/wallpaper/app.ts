import type { AppModule } from "../types";

export default {
	order: 2,
	frame: "window-wallpaper",
	resources: [
		{
			id: "wallpaper",
			path: "/wallpaper-studio/",
			title: "Wallpaper Studio",
			description: "Shape the live desktop wallpaper, mix its colors, and download your image.",
			icon: "paint-brush",
			experiment: true,
			occludesWallpaper: true,
		},
	],
} satisfies AppModule;
