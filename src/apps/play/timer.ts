import { query } from "../../site/dom";
export function mountTimer(node: HTMLElement) {
	let remaining = 300,
		end = 0,
		running = false;
	const start = query("[data-timer-start]", node),
		reset = query("[data-timer-reset]", node),
		digits = query(".timer-digits", node),
		status = query("[data-timer-status]", node);
	const paint = () => {
		if (running) {
			remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
			if (!remaining) {
				running = false;
				start.textContent = "Start again";
				status.textContent = "Five minutes, well spent.";
			}
		}
		digits.textContent = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`;
	};
	const toggle = () => {
		if (running) {
			paint();
			running = false;
			start.textContent = "Resume";
			status.textContent = "Focus session paused.";
		} else {
			if (!remaining) remaining = 300;
			end = Date.now() + remaining * 1000;
			running = true;
			start.textContent = "Pause";
			status.textContent = "Focus session running.";
		}
		paint();
	};
	const restart = () => {
		running = false;
		remaining = 300;
		start.textContent = "Start";
		status.textContent = "Timer reset.";
		paint();
	};
	start.addEventListener("click", toggle);
	reset.addEventListener("click", restart);
	const timer = setInterval(paint, 500);
	return () => {
		clearInterval(timer);
		start.removeEventListener("click", toggle);
		reset.removeEventListener("click", restart);
	};
}
