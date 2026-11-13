/** Keep storage writes off the input path; closing/backgrounding must not lose pending edits. */
export function setupNotes(note: HTMLTextAreaElement, label: HTMLElement) {
	try {
		note.value = localStorage.getItem("joq-personal-note") ?? "";
	} catch {
		label.textContent = "Storage unavailable; notes last for this visit";
	}
	let dirty = false;
	let debounce: ReturnType<typeof setTimeout> | undefined;
	let deadline: ReturnType<typeof setTimeout> | undefined;
	let idle: number | undefined;
	const cancel = () => {
		clearTimeout(debounce);
		clearTimeout(deadline);
		if (idle !== undefined) window.cancelIdleCallback(idle);
		debounce = deadline = idle = undefined;
	};
	const flush = () => {
		cancel();
		if (!dirty) return;
		try {
			localStorage.setItem("joq-personal-note", note.value);
			dirty = false;
			label.textContent = "Saved in this browser";
		} catch {
			label.textContent = "Could not save; keep a copy before closing";
		}
	};
	const input = () => {
		if (!dirty) label.textContent = "Saving…";
		dirty = true;
		clearTimeout(debounce);
		if (idle !== undefined) window.cancelIdleCallback(idle);
		idle = undefined;
		debounce = setTimeout(() => {
			if (window.requestIdleCallback) idle = window.requestIdleCallback(flush, { timeout: 500 });
			else flush();
		}, 250);
		deadline ??= setTimeout(flush, 2000);
	};
	const visibility = () => {
		if (document.visibilityState === "hidden") flush();
	};
	note.addEventListener("input", input);
	window.addEventListener("pagehide", flush);
	document.addEventListener("visibilitychange", visibility);
	return () => {
		flush();
		note.removeEventListener("input", input);
		window.removeEventListener("pagehide", flush);
		document.removeEventListener("visibilitychange", visibility);
	};
}
