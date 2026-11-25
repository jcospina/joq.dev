/** A lab round: the open design question, its stable candidate names and their specs. */
export interface Reference {
	label: string;
	href: string;
}

export interface Study {
	id: string;
	name: string;
	parent: string;
	change: string;
	secondary?: string;
	observation?: string;
	references: Reference[];
}

export interface LabRound {
	/** Written to `html[data-<attribute>]` while a candidate is active. */
	attribute: string;
	title: string;
	question: string;
	/** The first study is production. */
	studies: Study[];
}

/**
 * The open round, if any. Without one the review panel stays hidden.
 * Import the round's candidate styles from lab-panel.ts so they load only in lab mode.
 */
export const activeRound: LabRound | undefined = undefined;
