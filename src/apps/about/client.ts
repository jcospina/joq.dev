import { afterLoadIdle, fetchFragment } from "../../site/idle";

// Photo dialogs (photos/Viewer.astro) arrive from /fragments/about-photos/ once the page is idle,
// or on the first click. The dialog brings focus, Escape and close; this adds the backdrop.
const photosPath = "/fragments/about-photos/";

export function mount(node: HTMLElement) {
	const controller = new AbortController();
	const { signal } = controller;
	const letter = node.querySelector<HTMLElement>(".about-copy") ?? node;
	const viewers = new Map<string, HTMLDialogElement>();
	let loading: Promise<void> | undefined;
	const adopt = (dialogs: Iterable<HTMLDialogElement>) => {
		for (const dialog of dialogs) {
			viewers.set(dialog.dataset.photo ?? "", dialog);
			bindBackdrop(dialog, signal);
		}
	};
	// A window mounted again keeps the dialogs it already fetched.
	const present = letter.querySelectorAll<HTMLDialogElement>("dialog[data-photo]");
	if (present.length) {
		adopt(present);
		loading = Promise.resolve();
	}
	const load = () => {
		loading ??= fetchFragment(photosPath, document, signal)
			.then((fragment) => {
				const dialogs = [...fragment.querySelectorAll<HTMLDialogElement>("dialog[data-photo]")];
				letter.append(...dialogs);
				adopt(dialogs);
			})
			.catch(() => {
				// Let the next click try again.
				loading = undefined;
			});
		return loading;
	};
	afterLoadIdle(load, signal);
	node.addEventListener(
		"click",
		async (event) => {
			const opener = event.target instanceof Element && event.target.closest("[data-opens]");
			if (!(opener instanceof HTMLElement)) {
				return;
			}
			await load();
			const dialog = viewers.get(opener.dataset.opens ?? "");
			if (dialog && !dialog.open && !signal.aborted) {
				dialog.showModal();
			}
		},
		{ signal },
	);
	return () => {
		controller.abort();
		for (const dialog of viewers.values()) {
			dialog.close();
		}
	};
}

// A press that starts and ends outside the frame lands on the dialog itself: the backdrop.
// Requiring both ends keeps a drag that leaves the photo from closing it.
function bindBackdrop(dialog: HTMLDialogElement, signal: AbortSignal) {
	let pressedBackdrop = false;
	dialog.addEventListener(
		"pointerdown",
		(event) => {
			pressedBackdrop = event.target === dialog;
		},
		{ signal },
	);
	dialog.addEventListener(
		"click",
		(event) => {
			if (pressedBackdrop && event.target === dialog) {
				dialog.close();
			}
			pressedBackdrop = false;
		},
		{ signal },
	);
}
