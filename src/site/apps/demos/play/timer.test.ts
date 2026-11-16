import { afterEach, expect, test, vi } from "vitest";
import { mountTimer } from "./timer";

afterEach(() => {
	vi.useRealTimers();
	document.body.replaceChildren();
});

test("timer uses elapsed time, pauses, resets, and releases its interval on close", () => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
	const node = document.createElement("section");
	node.innerHTML =
		'<button data-timer-start>Start</button><button data-timer-reset>Reset</button><div class="timer-digits">05:00</div><p data-timer-status></p>';
	document.body.append(node);
	const start = node.querySelector<HTMLButtonElement>("[data-timer-start]");
	const reset = node.querySelector<HTMLButtonElement>("[data-timer-reset]");
	if (!start || !reset) throw new Error("Missing timer fixture");
	const cleanup = mountTimer(node);
	start.click();
	// Simulate a suspended tab: wall time advances without interval callbacks.
	vi.setSystemTime(new Date("2026-01-01T00:03:00Z"));
	vi.advanceTimersByTime(500);
	expect(node.querySelector(".timer-digits")?.textContent).toBe("02:00");
	start.click();
	vi.advanceTimersByTime(30_000);
	expect(node.querySelector(".timer-digits")?.textContent).toBe("02:00");
	start.click();
	vi.advanceTimersByTime(120_000);
	expect(node.querySelector(".timer-digits")?.textContent).toBe("00:00");
	expect(start.textContent).toBe("Start again");
	reset.click();
	expect(node.querySelector(".timer-digits")?.textContent).toBe("05:00");
	cleanup();
	expect(vi.getTimerCount()).toBe(0);
	start.click();
	expect(start.textContent).toBe("Start");
});
