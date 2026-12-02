import { isRecord } from "../site/objects";
import type { Resource } from "./types";

type Optional<T> = { [K in keyof T]-?: T extends Record<K, T[K]> ? never : K }[keyof T];
type Rule<T> = [T] extends [boolean]
	? "boolean"
	: string extends T
		? "string"
		: [T] extends [string]
			? Record<T, true>
			: never;
/** Every field needs a rule, so the type and the build and client checks cannot drift apart. */
type Rules<T> = {
	[K in keyof T]-?: K extends Optional<T>
		? Rule<Exclude<T[K], undefined>>
		: string extends T[K]
			? "text"
			: never;
};

const rules = {
	id: "text",
	path: "text",
	title: "text",
	description: "text",
	icon: "text",
	showWindowTitle: "boolean",
	launcher: "boolean",
	experiment: "boolean",
	desktopOnly: "boolean",
	occludesWallpaper: "boolean",
	kind: { article: true, status: true },
	published: "string",
	contentId: "string",
} as const satisfies Rules<Resource>;

type FieldRule = (typeof rules)[keyof typeof rules];

function allowed(field: unknown, rule: FieldRule) {
	if (rule === "text") {
		return typeof field === "string" && field.trim() !== "";
	}
	if (field === undefined) {
		return true;
	}
	return typeof rule === "string"
		? typeof field === rule
		: typeof field === "string" && Object.hasOwn(rule, field);
}

function requirement(key: string, rule: FieldRule) {
	if (rule === "text") {
		return `resource requires ${key}`;
	}
	return `${key} must be ${typeof rule === "string" ? `a ${rule}` : Object.keys(rule).join(" or ")}`;
}

/** Why `value` is not a resource, or undefined when it is one. */
export function resourceProblem(value: unknown): string | undefined {
	if (!isRecord(value)) {
		return "resource must be an object";
	}
	for (const [key, rule] of Object.entries(rules)) {
		if (!allowed(value[key], rule)) {
			return requirement(key, rule);
		}
	}
	if (value.experiment && value.launcher) {
		return `${String(value.id)} cannot be both an experiment and a launcher`;
	}
	return undefined;
}

export const isResource = (value: unknown): value is Resource =>
	resourceProblem(value) === undefined;
