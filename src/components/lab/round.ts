/** Lab rounds: each open design question, its stable candidate names and their specs. */

interface Reference {
	label: string;
	href: string;
}

interface Study {
	id: string;
	name: string;
	parent: string;
	change: string;
	secondary?: string;
	observation?: string;
	references: Reference[];
}

interface Toggle {
	id: string;
	label: string;
}

interface Fixture {
	/** A copy of the markup is appended to every element this selector matches. */
	into: string;
	markup: (props: Record<string, never>) => unknown;
}

interface LabRound {
	/** Written to `html[data-<attribute>]` while a candidate is active. */
	attribute: string;
	title: string;
	question: string;
	/** The first study is production. */
	studies: Study[];
	/** Each switch sets `html[data-<attribute>-<id>]` while on. */
	toggles?: Toggle[];
	/** Lab-only markup the candidates draw with, placed inside the production component. */
	fixture?: Fixture;
}

/**
 * The open rounds. Without one the review panel stays hidden.
 * Import each round's candidate styles from lab-panel.ts so they load only in lab mode.
 */
export const activeRounds: LabRound[] = [];
