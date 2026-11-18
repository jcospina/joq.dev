import type { AppModule } from "../types";
export default {
	order: 90,
	resources: [
		{
			id: "specimen",
			path: "/specimen/",
			title: "Afterglow specimen",
			description:
				"The locked Afterglow design system: foundations, components and reading states.",
			icon: "sliders-horizontal",
			launcher: false,
		},
	],
} satisfies AppModule;
