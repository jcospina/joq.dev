import { afterEach, expect, test, vi } from "vitest";
import { createAppMounter } from "../../apps/mount-client";
import type { AppClient, AppDefinition, ToolbarHost } from "../../apps/types";
import { mountAppContext } from "./app-context";

afterEach(() => vi.unstubAllGlobals());

test("a background window finishing its import cannot take the active window’s controls", async () => {
	vi.stubGlobal("matchMedia", () => new EventTarget());
	const world = document.createElement("div");
	world.innerHTML =
		"<div data-desk-context hidden><span data-app-name></span><div data-app-slot></div></div>";
	const slot = world.querySelector("[data-app-slot]");
	const context = mountAppContext(world);
	const first = Promise.withResolvers<AppClient>();
	const second = Promise.withResolvers<AppClient>();
	const load = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
	const mount = createAppMounter({ "./example/client.ts": load });
	const app: AppDefinition = {
		id: "example",
		view: "example",
		title: "Example",
		path: "/example/",
		description: "",
		icon: "",
	};
	function open(id: string) {
		const node = document.createElement("section");
		node.dataset.appContent = "";
		const button = document.createElement("button");
		node.append(button);
		const dispose = mount(node, app, (toolbar) => context.register(id, app.title, toolbar));
		return { node, button, dispose };
	}
	const client: AppClient = {
		mount(node) {
			const control = node.firstElementChild;
			if (!control) {
				throw new Error("Missing control");
			}
			return {
				mountToolbar({ slot }: ToolbarHost) {
					expect(slot.childElementCount).toBe(0);
					slot.append(control);
					return () => node.append(control);
				},
			};
		},
	};
	const a = open("a");
	context.activate("a");
	const b = open("b");
	context.activate("b");
	second.resolve(client);
	await second.promise;
	expect(slot?.firstElementChild).toBe(b.button);
	first.resolve(client);
	await first.promise;
	expect(a.button.parentElement).toBe(a.node);
	expect(slot?.firstElementChild).toBe(b.button);

	context.activate("a");
	expect(b.button.parentElement).toBe(b.node);
	expect(slot?.firstElementChild).toBe(a.button);
	b.dispose?.();
	expect(slot?.firstElementChild).toBe(a.button);
	a.dispose?.();
	expect(a.button.parentElement).toBe(a.node);
	expect(slot?.childElementCount).toBe(0);
});
