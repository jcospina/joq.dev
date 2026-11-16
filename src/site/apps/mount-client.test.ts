import { expect, test, vi } from "vitest";
import { createAppMounter } from "./mount-client";
import type { AppClient, AppDefinition } from "./types";

const app: AppDefinition = {
	id: "alias",
	path: "/alias/",
	title: "Alias",
	description: "Alias",
	icon: "play",
	view: "timer",
};
function windowNode() {
	const node = document.createElement("section");
	node.setAttribute("data-app-content", "");
	node.innerHTML = '<div class="window-content"><button>Start</button></div>';
	return node;
}
test("a resource alias loads its shared controller and disposes effects", async () => {
	const cleanup = vi.fn();
	const mount = vi.fn(() => cleanup);
	const node = windowNode();
	const dispose = createAppMounter({ "./timer/client.ts": async () => ({ mount }) })(node, app);
	expect(node.querySelector("[inert]")).not.toBeNull();
	await vi.waitFor(() => expect(mount).toHaveBeenCalledWith(node));
	expect(node.querySelector("[inert]")).toBeNull();
	dispose?.();
	expect(cleanup).toHaveBeenCalledOnce();
});
test("closing before an import completes never mounts stale content", async () => {
	let resolve!: (value: AppClient) => void;
	const loading = new Promise<AppClient>((done) => {
		resolve = done;
	});
	const mount = vi.fn();
	const dispose = createAppMounter({ "./timer/client.ts": () => loading })(windowNode(), app);
	dispose?.();
	resolve({ mount });
	await loading;
	expect(mount).not.toHaveBeenCalled();
});
test("loading chrome is ignored and failed controllers can retry", async () => {
	const mount = vi.fn();
	const load = vi
		.fn<() => Promise<AppClient>>()
		.mockRejectedValueOnce(new Error("offline"))
		.mockResolvedValue({ mount });
	const mounter = createAppMounter({ "./timer/client.ts": load });
	mounter(document.createElement("section"), app);
	expect(load).not.toHaveBeenCalled();
	const node = windowNode();
	const dispose = mounter(node, app);
	await vi.waitFor(() => expect(node.querySelector('[role="alert"]')).not.toBeNull());
	expect(node.querySelector("[inert]")).toBeNull();
	(node.querySelector("button:last-child") as HTMLButtonElement).click();
	await vi.waitFor(() => expect(mount).toHaveBeenCalledOnce());
	expect(node.querySelector('[role="alert"]')).toBeNull();
	dispose?.();
});
