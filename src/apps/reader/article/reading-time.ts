export const wordsPerMinute = 225;
export function readingMinutes(words: number) {
	return Math.ceil(words / wordsPerMinute);
}
