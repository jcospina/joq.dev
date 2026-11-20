import type { AppClient, AppDefinition } from "./types";

function showError(node: HTMLElement, retry: () => void) {
	node.dataset.clientState = "error";
	const doc = node.ownerDocument;
	const error = doc.createElement("p");
	error.setAttribute("role", "alert");
	error.textContent = "Interactive controls could not load. Your content is still available.";
	const template = doc.querySelector<HTMLTemplateElement>("#client-retry-template");
	const prototype = template?.content.querySelector("button");
	const button = prototype
		? (prototype.cloneNode(true) as HTMLButtonElement)
		: doc.createElement("button");
	if (!prototype) {
		button.type = "button";
		button.textContent = "Retry controls";
	}
	button.addEventListener("click", retry);
	(node.querySelector(".window-content") ?? node).append(error, button);
	return () => {
		button.removeEventListener("click", retry);
		button.remove();
		error.remove();
	};
}

function mountClient(node: HTMLElement, load: () => Promise<AppClient>) {
	let disposed = false;
	let cleanup: undefined | (() => void);
	let clearError: undefined | (() => void);
	const content = node.querySelector<HTMLElement>(".window-content");
	const wasInert = content?.hasAttribute("inert") ?? false;

	function clearBusy() {
		node.removeAttribute("aria-busy");
		if (!wasInert) {
			content?.removeAttribute("inert");
		}
	}

	function finish(client: AppClient) {
		if (!disposed) {
			cleanup = client.mount(node) || undefined;
			node.dataset.clientState = "ready";
		}
	}

	async function start() {
		clearError?.();
		node.setAttribute("aria-busy", "true");
		node.dataset.clientState = "loading";
		content?.setAttribute("inert", "");
		try {
			const client = await load();
			finish(client);
		} catch {
			if (!disposed) {
				clearError = showError(node, start);
			}
		} finally {
			if (!disposed) {
				clearBusy();
			}
		}
	}

	void start();
	return () => {
		disposed = true;
		clearBusy();
		cleanup?.();
		clearError?.();
	};
}

/** Preserve the engine's synchronous cleanup contract while importing controllers lazily. */
export function createAppMounter(clients: Record<string, () => Promise<AppClient>>) {
	return (node: HTMLElement, app: AppDefinition) => {
		const load = clients[`./${app.view}/client.ts`];
		if (load && node.hasAttribute("data-app-content")) {
			return mountClient(node, load);
		}
		return undefined;
	};
}
