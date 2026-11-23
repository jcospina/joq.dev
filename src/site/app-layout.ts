// CSS owns the breakpoint. Read its result on an element inside the named app container.
export function observeAppLayout(content: HTMLElement, changed: (mobile: boolean) => void) {
	const pane = content.closest(".window-content");
	if (!pane) {
		throw new Error("App content must be inside a window pane");
	}
	let previous: boolean | undefined;
	function sync() {
		const mobile = getComputedStyle(content).getPropertyValue("--app-layout").trim() === "mobile";
		if (mobile !== previous) {
			previous = mobile;
			changed(mobile);
		}
	}
	const observer = new ResizeObserver(sync);
	observer.observe(pane);
	sync();
	return () => observer.disconnect();
}
