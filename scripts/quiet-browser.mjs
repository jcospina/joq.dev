// Launches headed Playwright browsers on macOS without taking keyboard focus from the user's app.
// Windows still render at the display's full rate behind the user's work, so perf runs stay valid.
//
//   const browser = await launchQuietly(firefox, { headless: false });
//
// macOS activates a Playwright browser whenever it opens a window. A Swift guard, compiled on first
// use, hands focus straight back once per steal; activations the user starts are left alone.
// Firefox also loses Playwright's `-foreground` flag, which would otherwise activate it at launch.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const guardSource = String.raw`import AppKit

let workspace = NSWorkspace.shared
let debug = ProcessInfo.processInfo.environment["QUIET_BROWSER_DEBUG"] != nil
var userApp = workspace.frontmostApplication

func log(_ line: String) {
	FileHandle.standardError.write((line + "\n").data(using: .utf8)!)
}

func isPlaywright(_ app: NSRunningApplication?) -> Bool {
	app?.bundleURL?.path.contains("/ms-playwright/") ?? false
}

workspace.notificationCenter.addObserver(
	forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main
) { note in
	guard let app = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication
	else { return }
	if debug {
		log("activated " + (app.localizedName ?? "?") + " at " + String(Int(Date().timeIntervalSince1970 * 1000)))
	}
	if !isPlaywright(app) {
		userApp = app
		return
	}
	// A held mouse button or Command key means the user switched to the window on purpose.
	if NSEvent.pressedMouseButtons != 0 || NSEvent.modifierFlags.contains(.command) { return }
	guard let user = userApp, !user.isTerminated, !isPlaywright(user) else { return }
	let open = Process()
	open.executableURL = URL(fileURLWithPath: "/usr/bin/open")
	if let id = user.bundleIdentifier {
		open.arguments = ["-b", id]
	} else if let path = user.bundleURL?.path {
		open.arguments = ["-a", path]
	} else {
		return
	}
	try? open.run()
}

// Exit as soon as the launching process goes away and closes our stdin.
FileHandle.standardInput.readabilityHandler = { handle in
	if handle.availableData.isEmpty { exit(0) }
}
log("quiet-browser: ready")
RunLoop.main.run()
`;

function guardBinary() {
	const hash = createHash("sha256").update(guardSource).digest("hex").slice(0, 12);
	const dir = join(import.meta.dirname, "..", "node_modules", ".cache", "quiet-browser");
	const binary = join(dir, `guard-${hash}`);
	if (!existsSync(binary)) {
		mkdirSync(dir, { recursive: true });
		const source = join(dir, `guard-${hash}.swift`);
		writeFileSync(source, guardSource);
		const result = spawnSync("xcrun", ["swiftc", "-O", source, "-o", binary], { encoding: "utf8" });
		if (result.status !== 0) {
			throw new Error(`Could not compile the focus guard:\n${result.stderr}`);
		}
	}
	return binary;
}

/** Starts the focus guard. It exits by itself when this process exits. */
export function startFocusGuard() {
	if (process.platform !== "darwin") {
		return Promise.resolve({ stop() {} });
	}
	const child = spawn(guardBinary(), [], { stdio: ["pipe", "ignore", "pipe"] });
	const stop = () => {
		if (child.exitCode === null) {
			child.kill();
		}
	};
	process.once("exit", stop);
	return new Promise((resolve, reject) => {
		let output = "";
		child.stderr.on("data", (chunk) => {
			output += chunk;
			if (output.includes("quiet-browser: ready")) {
				resolve({ stop });
			}
		});
		child.once("exit", (code) =>
			reject(new Error(`Focus guard exited (${code}): ${output.trim()}`)),
		);
	});
}

/** `browserType.launch()` that never leaves a headed browser in front of the user's app. */
export async function launchQuietly(browserType, options = {}) {
	if (options.headless !== false) {
		return browserType.launch(options);
	}
	const guard = await startFocusGuard();
	const ignoreDefaultArgs =
		options.ignoreDefaultArgs === true
			? true
			: [
					...(options.ignoreDefaultArgs ?? []),
					...(browserType.name() === "firefox" ? ["-foreground"] : []),
				];
	try {
		const browser = await browserType.launch({ ...options, ignoreDefaultArgs });
		browser.once("disconnected", guard.stop);
		return browser;
	} catch (error) {
		guard.stop();
		throw error;
	}
}
