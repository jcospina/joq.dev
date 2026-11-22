export function currentLink(path: string, destination: string) {
	if (path === destination) {
		return "page";
	}
	return path.startsWith(destination) ? "location" : undefined;
}
