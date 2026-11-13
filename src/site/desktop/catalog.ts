import { createRegistry, type AppDefinition as DesktopApp } from "../../lib/desktop";
export interface AppDefinition extends DesktopApp {
	view: "about" | "writing" | "notes" | "apps" | "article";
	description: string;
	icon: string;
	launcher?: boolean;
}
export interface Article {
	id: string;
	index: number;
	title: string;
	description: string;
	sections: { id: string; title: string; paragraphs: string[]; note: string }[];
}

export const articles: Article[] = [];
export const apps: AppDefinition[] = [
	{
		id: "about",
		view: "about",
		path: "/about/",
		title: "About me",
		description: "Juan Camilo Ospina. I build software. I write to think.",
		icon: "about",
		launcher: true,
	},
	{
		id: "writing",
		view: "writing",
		path: "/blog/",
		title: "Blog",
		description: "Writing and field notes by Juan Camilo Ospina.",
		icon: "writing",
		launcher: true,
	},
	{
		id: "notes",
		view: "notes",
		path: "/notes/",
		title: "Notes",
		description: "A private scratchpad saved in your browser.",
		icon: "notes",
		launcher: true,
	},
	{
		id: "apps",
		view: "apps",
		path: "/apps/",
		title: "Mini apps",
		description: "Small tools and experiments.",
		icon: "apps",
		launcher: true,
	},
	...articles.map((article) => ({
		id: `article-${article.id}`,
		view: "article" as const,
		path: `/blog/${article.id}/`,
		title: article.title,
		description: article.description,
		icon: "document",
	})),
];
export const registry = createRegistry(apps);
