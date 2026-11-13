import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setupNotes } from "./notes";

let cleanup: () => void;
let note: HTMLTextAreaElement;
let label: HTMLElement;
beforeEach(() => {
	vi.useFakeTimers();
	localStorage.clear();
	note = document.createElement("textarea");
	label = document.createElement("span");
	cleanup = setupNotes(note, label);
});
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.useRealTimers();
});
function input(value: string) {
	note.value = value;
	note.dispatchEvent(new Event("input"));
}
it("coalesces typing without synchronous input writes and persists the latest value", () => {
	const save = vi.spyOn(Storage.prototype, "setItem");
	input("first");
	vi.advanceTimersByTime(200);
	input("latest");
	expect(save).not.toHaveBeenCalled();
	vi.advanceTimersByTime(250);
	expect(save).toHaveBeenCalledTimes(1);
	expect(localStorage.getItem("joq-personal-note")).toBe("latest");
	expect(label.textContent).toBe("Saved in this browser");
});
it("flushes continuous typing by the deadline", () => {
	for (let i = 0; i < 20; i++) {
		input(String(i));
		vi.advanceTimersByTime(100);
	}
	expect(localStorage.getItem("joq-personal-note")).toBe("19");
});
it("flushes on close and removes timers and listeners", () => {
	input("close immediately");
	cleanup();
	expect(localStorage.getItem("joq-personal-note")).toBe("close immediately");
	expect(vi.getTimerCount()).toBe(0);
	input("detached");
	vi.advanceTimersByTime(3000);
	expect(localStorage.getItem("joq-personal-note")).toBe("close immediately");
});
it("flushes before backgrounding or page exit", () => {
	input("page exit");
	window.dispatchEvent(new Event("pagehide"));
	expect(localStorage.getItem("joq-personal-note")).toBe("page exit");
	input("background");
	vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
	document.dispatchEvent(new Event("visibilitychange"));
	expect(localStorage.getItem("joq-personal-note")).toBe("background");
});
it("cancels an idle save when closing and persists the latest edit", () => {
	const idle = vi.fn().mockReturnValue(42);
	const cancel = vi.fn();
	vi.stubGlobal("requestIdleCallback", idle);
	vi.stubGlobal("cancelIdleCallback", cancel);
	input("idle");
	vi.advanceTimersByTime(250);
	expect(idle).toHaveBeenCalled();
	cleanup();
	expect(cancel).toHaveBeenCalledWith(42);
	expect(localStorage.getItem("joq-personal-note")).toBe("idle");
	vi.unstubAllGlobals();
});
it("reports storage failure and retries the pending edit on exit", () => {
	vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
		throw new Error("quota");
	});
	input("keep this");
	vi.advanceTimersByTime(250);
	expect(label.textContent).toContain("Could not save");
	window.dispatchEvent(new Event("pagehide"));
	expect(localStorage.getItem("joq-personal-note")).toBe("keep this");
});
