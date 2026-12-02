/** A token or computed length as a number; blank or invalid text gives the fallback. */
export function cssNumber(text: string, fallback = 0) {
	const value = Number.parseFloat(text);
	return Number.isFinite(value) ? value : fallback;
}
