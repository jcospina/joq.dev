import type { ImageMetadata } from "astro";
import portraitPhoto from "./juan-camilo.webp";
import storiesPhoto from "./stories.webp";
import tartaPhoto from "./tarta-vasca.webp";

/** A photo shown in an instant frame in the letter and, enlarged, in its own dialog. */
export interface Photo {
	/** Pairs the photo's button with its dialog through `data-opens` and `data-photo`. */
	id: string;
	src: ImageMetadata;
	alt: string;
	/** Handwritten on the frame's bottom margin. */
	caption: string;
}

export const portrait: Photo = {
	id: "portrait",
	src: portraitPhoto,
	alt: "Juan Camilo seated at a table beneath flowering branches",
	caption: "So you know who's writing.",
};

export const tarta: Photo = {
	id: "tarta-vasca",
	src: tartaPhoto,
	alt: "A homemade tarta vasca on a floral plate, with a slice cut out",
	caption: "Tarta vasca",
};

export const stories: Photo = {
	id: "stories",
	src: storiesPhoto,
	alt: "stories I have collected in the past couple of years",
	caption: "Favourite stories",
};

export const photos = [portrait, tarta, stories];
