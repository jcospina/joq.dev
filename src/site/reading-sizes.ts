export const readingSizes = [
	{ value: "small", label: "Small", variant: "md" },
	{ value: "default", label: "Default", variant: "lg" },
	{ value: "large", label: "Large", variant: "xl" },
	{ value: "extra-large", label: "Extra large", variant: "2xl" },
] as const;

export const defaultReadingSize = readingSizes[1];
