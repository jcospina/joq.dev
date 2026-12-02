/** The addresses printed in the letterhead. Off-site profiles open in a new tab. */
export interface Destination {
	href: string;
	/** The address as printed on the stationery. */
	printed: string;
	/** A mask in letterhead/icons/, named in View.css. */
	icon: "pen-nib" | "github-mark" | "linkedin-logo";
	external: boolean;
}

export const destinations: Destination[] = [
	{ href: "/blog/", printed: "joq.dev/blog", icon: "pen-nib", external: false },
	{
		href: "https://github.com/jcospina",
		printed: "github.com/jcospina",
		icon: "github-mark",
		external: true,
	},
	{
		href: "https://linkedin.com/in/jcospinaq",
		printed: "linkedin.com/in/jcospinaq",
		icon: "linkedin-logo",
		external: true,
	},
];

/** Marks off-site profiles rel="me" so they point back to the same person. */
export function target(destination: Destination) {
	return destination.external ? { target: "_blank", rel: "me noopener noreferrer" } : {};
}
