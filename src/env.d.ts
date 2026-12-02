/// <reference types="astro/client" />

interface HTMLElementEventMap {
	/** The light or the lit surfaces changed; illumination and the glass rim repaint. */
	illuminationchange: Event;
	/** A desktop window animation started; detail is its duration in ms. */
	windowmotion: CustomEvent<number>;
	/** The wallpaper art on this canvas changed. */
	wallpaperchange: Event;
}
