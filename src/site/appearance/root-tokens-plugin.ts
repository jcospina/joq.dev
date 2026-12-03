import { fileURLToPath } from "node:url";
import { type Plugin, runnerImport } from "vite";

const id = "virtual:root-tokens.css";
const resolved = `\0${id}`;
// Loaded by astro.config.mjs, where plain Node cannot resolve the app's extensionless imports.
const source = fileURLToPath(new URL("./root-tokens.ts", import.meta.url));

export function rootTokens(): Plugin {
	return {
		name: "joq:root-tokens",
		resolveId(request) {
			return request === id ? resolved : undefined;
		},
		async load(request) {
			if (request !== resolved) {
				return;
			}
			const { module, dependencies } = await runnerImport<{ rootTokensCss: string }>(source);
			for (const file of dependencies) {
				this.addWatchFile(file);
			}
			return module.rootTokensCss;
		},
	};
}
