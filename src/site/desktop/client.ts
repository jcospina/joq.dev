import { createRegistry } from "../../lib/desktop";
import { createDesktop, createHTMLLoader } from "../../lib/desktop/browser";
import type { AppDefinition } from "./catalog";
import { setupNotes } from "./notes";

const query = <T extends HTMLElement = HTMLElement>(
	selector: string,
	root: ParentNode = document,
) => root.querySelector<T>(selector)!;
const registry = createRegistry(JSON.parse(query("#app-registry").textContent!) as AppDefinition[]);
let metadataPath: string | undefined;
function metadata(app: AppDefinition | undefined) {
	if (location.pathname === "/") app = undefined;
	const path = app?.path ?? "/";
	if (metadataPath === path) return;
	metadataPath = path;
	document.title = app ? `${app.title} — joq.dev` : "Juan’s desktop — joq.dev";
	const description = app?.description ?? "A personal desktop for articles, notes, and small apps.";
	query<HTMLMetaElement>('meta[name="description"]').content = description;
	query<HTMLMetaElement>('meta[property="og:title"]').content = document.title;
	query<HTMLMetaElement>('meta[property="og:description"]').content = description;
	const url = `https://joq.dev${app?.path ?? "/"}`;
	query<HTMLLinkElement>('link[rel="canonical"]').href = url;
	query<HTMLMetaElement>('meta[property="og:url"]').content = url;
	query("[data-page-schema]").textContent = JSON.stringify({
		"@context": "https://schema.org",
		"@type": app?.id.startsWith("article-") ? "Article" : "WebPage",
		headline: app?.title ?? document.title,
		description,
		url,
		author: { "@type": "Person", name: "Juan Camilo Ospina" },
	});
}

const desktop = query("#desktop");
createDesktop({
	root: document,
	desktop,
	tasks: query("#tasks"),
	launcher: query("#launcher"),
	toggle: query<HTMLButtonElement>("#launcher-toggle"),
	status: query("#desktop-status"),
	showDesktop: query("#show-desktop"),
	apps: [...registry.values()],
	initialPath: desktop.dataset.initialPath,
	initialWindow: query("[data-window]", desktop),
	windowTemplate: query<HTMLTemplateElement>("#window-template"),
	history: true,
	load: createHTMLLoader(document),
	onActiveChange: (app) => metadata(app ? registry.get(app.path) : undefined),
	mount(node) {
		const note = node.querySelector<HTMLTextAreaElement>("[data-note]");
		const cleanupNotes = note ? setupNotes(note, query("[data-note-state]", node)) : undefined;
		const reading = (event: MouseEvent) => {
			const button = (event.target as HTMLElement).closest("button");
			if (!button) return;
			if (button.hasAttribute("data-text-size")) {
				const size = Number(node.dataset.size ?? 18);
				const next = size >= 24 ? 16 : size + 2;
				node.dataset.size = String(next);
				node.style.setProperty("--reading-size", `${next}px`);
				button.setAttribute("aria-label", `Text size ${next} pixels; change size`);
			}
			if (button.hasAttribute("data-reading-theme")) {
				node.classList.toggle("night");
				button.setAttribute("aria-pressed", String(node.classList.contains("night")));
			}
		};
		node.addEventListener("click", reading);
		return () => {
			cleanupNotes?.();
			node.removeEventListener("click", reading);
		};
	},
});
const clock = query<HTMLTimeElement>("#clock");
function tick() {
	const now = new Date();
	clock.dateTime = now.toISOString();
	clock.textContent = new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit" }).format(
		now,
	);
}
tick();
setInterval(tick, 60_000);
document.documentElement.classList.add("desktop-ready");
