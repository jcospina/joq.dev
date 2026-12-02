import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Plugin } from "vite";

/**
 * Astro builds client scripts before rendering pages, so this records the desktop shell's hashed
 * chunks for DesktopLayout, which has wide viewports fetch them with the styles; phones never do.
 */
const shellModule = "/src/site/desktop/client.ts";
const record = join(process.cwd(), "node_modules/.astro/desktop-shell-chunks.json");

export function desktopShellPreload(): Plugin {
	return {
		name: "joq:desktop-shell-preload",
		apply: "build",
		generateBundle(_options, bundle) {
			if (this.environment.name !== "client") {
				return;
			}
			const chunks = new Map(
				Object.values(bundle)
					.filter((output) => output.type === "chunk")
					.map((chunk) => [chunk.fileName, chunk]),
			);
			const shell = [...chunks.values()].find((chunk) =>
				chunk.facadeModuleId?.endsWith(shellModule),
			);
			if (!shell) {
				this.error(`The client build has no chunk for ${shellModule}`);
			}
			// The shell and every chunk it imports statically. Page entries are left out: the page's own
			// script tags already fetch them and what they import.
			const files: string[] = [];
			const visit = (name: string) => {
				if (files.includes(name) || chunks.get(name)?.isEntry) {
					return;
				}
				files.push(name);
				for (const dependency of chunks.get(name)?.imports ?? []) {
					visit(dependency);
				}
			};
			visit(shell.fileName);
			mkdirSync(dirname(record), { recursive: true });
			writeFileSync(record, JSON.stringify(files.map((file) => `/${file}`)));
		},
	};
}

/** The desktop shell's chunk URLs from the last build. Dev serves modules unbundled, so none. */
export function desktopShellChunks(): string[] {
	if (!import.meta.env.PROD) {
		return [];
	}
	const files: unknown = JSON.parse(readFileSync(record, "utf8"));
	if (!Array.isArray(files) || !files.every((file) => typeof file === "string")) {
		throw new Error(`${record} should list the desktop shell's chunk URLs`);
	}
	return files;
}
