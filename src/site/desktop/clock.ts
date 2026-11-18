export function mountClock(clock: HTMLTimeElement) {
	const formatter = new Intl.DateTimeFormat("en-GB", {
		timeZone: "America/Bogota",
		hour: "2-digit",
		minute: "2-digit",
	});
	const tick = () => {
		const now = new Date();
		clock.textContent = `BOG ${formatter.format(now)}`;
		clock.dateTime = now.toISOString();
	};
	tick();
	const timer = window.setInterval(tick, 30_000);
	return () => clearInterval(timer);
}
