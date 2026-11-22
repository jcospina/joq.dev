export { amber300 } from "../../appearance/design-config";

export const springLift = {
	duration: 560,
	easing: "cubic-bezier(.2,.9,.3,1)",
	startY: 100,
	startScale: 0.78,
	peakY: -12,
	peakScale: 1.025,
	peakOffset: 0.68,
} as const;

export const centeredRetreat = { duration: 150, scale: 0.8 } as const;

export const dockGlassSlide = { duration: 260, easing: "cubic-bezier(.22,.74,.22,1)" } as const;
