import type { AppModule, Resource } from "../types";

export const notFound = {
	id: "not-found",
	path: "/status/404/",
	title: "Page not found",
	description: "You are looking something that does not exist (yet)",
	icon: "link-break-regular",
	kind: "status",
} satisfies Resource;

export default {
	frame: "window-status window-not-found",
	resources: [notFound],
} satisfies AppModule;
