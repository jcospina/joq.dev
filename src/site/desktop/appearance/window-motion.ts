import type { WindowChange } from "../../../lib/desktop/browser";

import { centeredRetreat, springLift } from "./design-config";

const openFrames: Keyframe[] = [
	{ opacity: 0, transform: `translateY(${springLift.startY}px) scale(${springLift.startScale})` },
	{
		offset: springLift.peakOffset,
		opacity: 1,
		transform: `translateY(${springLift.peakY}px) scale(${springLift.peakScale})`,
	},
	{ opacity: 1, transform: "none" },
];

// This Bézier represents 1 − (1 − t)² with a linear time axis.
const easeOutQuad = "cubic-bezier(0.333333,0.666667,0.666667,1)";

export function mountWindowMotion(world: HTMLElement) {
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	const finish = () => {
		if (reduced.matches) {
			for (const animation of world.getAnimations({ subtree: true })) {
				if (animation.id === "desktop-window") {
					animation.finish();
				}
			}
		}
	};
	reduced.addEventListener("change", finish);

	function animateWindow(node: HTMLElement, change: WindowChange) {
		if (reduced.matches) {
			return;
		}
		let frames = openFrames;
		let duration: number = springLift.duration;
		let easing: string = springLift.easing;
		if (change === "close") {
			frames = [
				{ opacity: 1, transform: "scale(1)" },
				{ opacity: 0, transform: `scale(${centeredRetreat.scale})` },
			];
			duration = centeredRetreat.duration;
			easing = easeOutQuad;
		} else if (typeof change === "object") {
			const { from } = change;
			const to = node.getBoundingClientRect();
			if (!to.width || !to.height) {
				return;
			}
			frames = [
				{
					transformOrigin: "top left",
					transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width}, ${from.height / to.height})`,
				},
				{ transformOrigin: "top left", transform: "none" },
			];
		}
		const animation = node.animate(frames, { id: "desktop-window", duration, easing });
		world.dispatchEvent(new CustomEvent("windowmotion", { detail: duration }));
		return animation;
	}

	return { animateWindow, destroy: () => reduced.removeEventListener("change", finish) };
}
