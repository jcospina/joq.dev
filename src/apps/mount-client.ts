import type { AppClient, AppDefinition, MountedApp, MountToolbar } from "./types";

type RegisterAppContext = (mountToolbar?: MountToolbar) => () => void;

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

function mountClient(
	node: HTMLElement,
	load: () => Promise<AppClient>,
	register?: RegisterAppContext,
) {
	let disposed = false;
	let app: MountedApp | undefined;
	let unregister: (() => void) | undefined;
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
			const mounted = client.mount(node);
			app = typeof mounted === "function" ? { destroy: mounted } : (mounted ?? undefined);
			node.dataset.clientState = "ready";
			unregister = register?.(app?.mountToolbar?.bind(app));
		}
	}

	async function start() {
		clearError?.();
		unregister?.();
		unregister = undefined;
		node.setAttribute("aria-busy", "true");
		node.dataset.clientState = "loading";
		content?.setAttribute("inert", "");
		try {
			const client = await load();
			finish(client);
		} catch {
			if (!disposed) {
				app?.destroy?.();
				app = undefined;
				clearError = showError(node, start);
				unregister = register?.();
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
		unregister?.();
		app?.destroy?.();
		clearError?.();
	};
}

/** Preserve the engine's synchronous cleanup contract while importing controllers lazily. */
export function createAppMounter(clients: Record<string, () => Promise<AppClient>>) {
	return (node: HTMLElement, app: AppDefinition, register?: RegisterAppContext) => {
		if (!node.hasAttribute("data-app-content")) {
			return undefined;
		}
		const load = clients[`./${app.view}/client.ts`];
		return load ? mountClient(node, load, register) : register?.();
	};
}
