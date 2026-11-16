import { query } from "../../dom";
import { setupNotes } from "../demos/notes/notes";
export function mount(node: HTMLElement) {
	return setupNotes(
		query<HTMLTextAreaElement>("[data-note]", node),
		query("[data-note-state]", node),
	);
}
