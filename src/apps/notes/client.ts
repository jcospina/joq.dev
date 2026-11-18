import { query } from "../../site/dom";
import { setupNotes } from "./notes";
export function mount(node: HTMLElement) {
	return setupNotes(
		query<HTMLTextAreaElement>("[data-note]", node),
		query("[data-note-state]", node),
	);
}
