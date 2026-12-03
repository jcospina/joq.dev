interface FirstPaintConfig {
	lightKey: string;
	wallpaperKey: string;
	windowKey: string;
	fullScreenParam: string;
	desktopShell: string[];
	mobileViewport: string;
}

/**
 * Inlined in <head> ahead of every stylesheet by DesktopLayout.astro, so it runs before any sheet
 * applies. It can read nothing from its module: every value comes in through the config.
 */
export function prepareFirstPaint({
	lightKey,
	wallpaperKey,
	windowKey,
	fullScreenParam,
	desktopShell,
	mobileViewport,
}: FirstPaintConfig) {
	const html = document.documentElement;
	const phone = matchMedia(mobileViewport).matches;
	const search = new URLSearchParams(location.search);
	html.toggleAttribute("data-lab", search.get("lab") === "true");
	// A full-screen link waits for the shell too, rather than flash the window at its usual size.
	const maximizedLink = search.get(fullScreenParam) === "true" && !phone;
	const saved = readSaved();
	html.dataset.desktopStart =
		history.state?.desktop || maximizedLink || saved ? "restore" : "fresh";
	if (!phone) {
		preloadShell();
	}
	document.addEventListener("DOMContentLoaded", () => {
		if (!html.hasAttribute("data-desktop-mounting")) {
			delete html.dataset.desktopStart;
		}
	});

	/** Marks the saved theme and reports whether the visitor saved anything the desktop restores. */
	function readSaved() {
		try {
			const stored = localStorage.getItem(lightKey);
			// The theme switch rests at full day or full night; a light saved mid-dusk takes the nearer end.
			const light = Number(stored) >= 50 ? 100 : 0;
			// root-tokens.ts paints a night start from this mark, so the saved theme is the first paint.
			html.dataset.initialLight = String(light);
			if (stored !== null && stored !== String(light)) {
				localStorage.setItem(lightKey, String(light));
			}
			return Boolean(
				light || localStorage.getItem(windowKey) || localStorage.getItem(wallpaperKey),
			);
		} catch {
			return false;
		}
	}

	// Wide viewports fetch the desktop shell with the styles (shell-preload.ts). A returning desktop
	// stays hidden until the shell runs, so it fetches first; a fresh one waits for the styles.
	function preloadShell() {
		for (const href of desktopShell) {
			const link = document.createElement("link");
			link.rel = "modulepreload";
			link.dataset.desktopShell = "";
			link.fetchPriority = html.dataset.desktopStart === "restore" ? "high" : "low";
			link.href = href;
			document.head.append(link);
		}
	}
}
