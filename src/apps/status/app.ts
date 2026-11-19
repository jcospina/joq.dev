import type { AppModule, Resource } from "../types";

export const notFound = {
	id: "not-found",
	path: "/status/404/",
	title: "Page not found",
	description: "You are looking something that does not exist (yet)",
	icon: "link-break",
	kind: "status",
} satisfies Resource;

export default { resources: [notFound] } satisfies AppModule;
