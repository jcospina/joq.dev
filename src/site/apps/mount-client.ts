import type { AppClient, AppDefinition } from "./types";

/** Preserve the engine's synchronous cleanup contract while importing controllers lazily. */
export function createAppMounter(clients: Record<string, () => Promise<AppClient>>) {
	return (node: HTMLElement, app: AppDefinition) => {
		const load = clients[`./${app.view}/client.ts`];
		// Loading/error windows are engine chrome, not application content.
		if (!load || !node.hasAttribute("data-app-content")) return;
		let disposed = false;
		let cleanup: undefined | (() => void);
		let error: HTMLElement | undefined;
		let retry: HTMLButtonElement | undefined;
		const content = node.querySelector<HTMLElement>(".window-content");
		const wasInert = content?.hasAttribute("inert") ?? false;
		const start = async () => {
			error?.remove();
			retry?.remove();
			node.setAttribute("aria-busy", "true");
			node.dataset.clientState = "loading";
			content?.setAttribute("inert", "");
			try {
				const client = await load();
				if (disposed) return;
				cleanup = client.mount(node) || undefined;
				node.dataset.clientState = "ready";
			} catch {
				if (disposed) return;
				node.dataset.clientState = "error";
				error = node.ownerDocument.createElement("p");
				error.setAttribute("role", "alert");
				error.textContent = "Interactive controls could not load. Your content is still available.";
				retry = node.ownerDocument.createElement("button");
				retry.type = "button";
				retry.textContent = "Retry controls";
				retry.addEventListener("click", start);
				(node.querySelector(".window-content") ?? node).append(error, retry);
			} finally {
				if (!disposed) {
					node.removeAttribute("aria-busy");
					if (!wasInert) content?.removeAttribute("inert");
				}
			}
		};
		void start();
		return () => {
			disposed = true;
			if (!wasInert) content?.removeAttribute("inert");
			node.removeAttribute("aria-busy");
			cleanup?.();
			retry?.removeEventListener("click", start);
			error?.remove();
			retry?.remove();
		};
	};
}
