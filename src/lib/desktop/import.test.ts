// @vitest-environment node
import { expect, it } from "vitest";
import { createDesktop, createHTMLLoader } from "./browser";
import { emptyState, reduce } from "./index";

it("can be imported on a server without a DOM or Astro runtime", () => {
	expect(typeof document).toBe("undefined");
	expect(typeof createDesktop).toBe("function");
	expect(typeof createHTMLLoader).toBe("function");
	const state = reduce(emptyState(), { type: "open", path: "/tool/" });
	expect(state.windows[0]?.path).toBe("/tool/");
});
