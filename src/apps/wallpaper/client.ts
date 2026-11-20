import { Studio } from "./studio";
export function mount(node: HTMLElement) {
	const studio = new Studio(node);
	return () => studio.destroy();
}
