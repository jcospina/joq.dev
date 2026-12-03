// Build-only. Turns a function into the minified body of an inline <script> that calls it once.
import { minifySync } from "vite";

/** Only the function's own source is inlined, so it must not read its module's scope. */
export function inlineScript<Config>(run: (config: Config) => void, config: Config) {
	const { code, errors } = minifySync("inline.js", `(${run})(${JSON.stringify(config)})`);
	if (errors.length) {
		throw new Error(
			`Cannot minify ${run.name}: ${errors.map((error) => error.message).join("; ")}`,
		);
	}
	// A "</" inside a string would end the script element early.
	return code.replaceAll("</", "<\\/");
}
