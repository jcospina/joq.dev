import { expect, test, vi } from "vitest";
import { createAppMounter } from "./mount-client";
import type { AppClient, AppDefinition, MountToolbar } from "./types";

const app: AppDefinition = {
	id: "alias",
	path: "/alias/",
	title: "Alias",
	description: "Alias",
	icon: "document",
	view: "reader",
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
	const dispose = createAppMounter({ "./reader/client.ts": async () => ({ mount }) })(node, app);
	expect(node.querySelector("[inert]")).not.toBeNull();
	await vi.waitFor(() => expect(mount).toHaveBeenCalledWith(node));
	expect(node.querySelector("[inert]")).toBeNull();
	dispose?.();
	expect(cleanup).toHaveBeenCalledOnce();
});
test("closing before an import completes never mounts stale content", async () => {
	const loading = Promise.withResolvers<AppClient>();
	const mount = vi.fn();
	const ready = vi.fn();
	const dispose = createAppMounter({ "./reader/client.ts": () => loading.promise })(
		windowNode(),
		app,
		ready,
	);
	dispose?.();
	loading.resolve({ mount });
	await loading.promise;
	expect(mount).not.toHaveBeenCalled();
	expect(ready).not.toHaveBeenCalled();
});
test("loading chrome is ignored and failed controllers can retry", async () => {
	const slot = document.createElement("div");
	const command = document.createElement("button");
	const client = {
		command,
		mountToolbar({ slot }: { slot: HTMLElement }) {
			slot.append(this.command);
			return () => this.command.remove();
		},
	};
	const mount = vi.fn(() => client);
	const narrow = Object.assign(new EventTarget(), {
		media: "",
		matches: false,
		onchange: null,
		addListener: vi.fn(),
		removeListener: vi.fn(),
	});
	const register = (toolbar?: MountToolbar) => toolbar?.({ slot, narrow }) ?? (() => {});
	const load = vi
		.fn<() => Promise<AppClient>>()
		.mockRejectedValueOnce(new Error("offline"))
		.mockResolvedValue({ mount });
	const mounter = createAppMounter({ "./reader/client.ts": load });
	mounter(document.createElement("section"), app, register);
	expect(load).not.toHaveBeenCalled();
	const node = windowNode();
	const dispose = mounter(node, app, register);
	await vi.waitFor(() => expect(node.querySelector('[role="alert"]')).not.toBeNull());
	expect(slot.childElementCount).toBe(0);
	expect(node.querySelector("[inert]")).toBeNull();
	(node.querySelector("button:last-child") as HTMLButtonElement).click();
	await vi.waitFor(() => expect(mount).toHaveBeenCalledOnce());
	expect(node.querySelector('[role="alert"]')).toBeNull();
	expect(slot.firstElementChild).toBe(command);
	dispose?.();
	expect(slot.childElementCount).toBe(0);
});
