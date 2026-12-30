// A browser test's page reaches Vitest's server through a WebSocket, and
// Vitest's client (@vitest/browser/dist/client.js) can't get over a first
// attempt that fails. It opens another two seconds later, but what waits for
// the connection goes on waiting for the first, and after a minute the run
// fails with "Cannot connect to the server in 60 seconds" and the file's
// tests never run. An attempt that neither opens nor closes is never tried
// again at all. Both happen now and then on a loaded machine.
//
// This gives the client a wait that lasts from one attempt to the next, and
// closes an attempt that hasn't opened in ATTEMPT_MS, which sets off another.
import type { Plugin } from "vitest/config";

/** How long one attempt to connect has. They take under half a second, on a loaded machine too. */
export const ATTEMPT_MS = 10_000;

const CLIENT = /\/@vitest\/browser\/dist\/client\.js(\?|$)/;

/** What's replaced in Vitest's client, each there once, and what by. */
const CHANGES: [from: string, to: string][] = [
  // One wait, kept until an attempt opens.
  ["\tlet openPromise;\n", "\tlet openPromise;\n\tlet settleOpen;\n"],
  [
    "openPromise = new Promise((resolve, reject) => {",
    `const attempt = ctx.ws;
		const stuck = setTimeout(() => attempt.close(), ${ATTEMPT_MS});
		attempt.addEventListener("open", () => clearTimeout(stuck));
		attempt.addEventListener("close", () => clearTimeout(stuck));
		if (settleOpen) attempt.addEventListener("open", () => {
			tries = reconnectTries;
			settleOpen?.();
		});
		else openPromise = new Promise((resolveOpen, rejectOpen) => {
			const resolve = settleOpen = () => {
				settleOpen = undefined;
				clearTimeout(timeout);
				resolveOpen();
			};
			const reject = (error) => {
				settleOpen = undefined;
				rejectOpen(error);
			};`,
  ],
];

/** Vitest's client, `code`, with CHANGES made. Throws if it isn't as they expect, as after an upgrade. */
export function patchClient(code: string): string {
  return CHANGES.reduce((patched, [from, to]) => {
    if (patched.split(from).length !== 2)
      throw new Error(
        `Vitest's browser client has changed, so tests/browser-connection.mts can't patch it: "${from.trim()}" isn't there once. ` +
          "If its waitForConnection() now outlasts an attempt that fails, delete the patch; or else bring it up to date.",
      );
    return patched.replace(from, () => to);
  }, code);
}

/** The Vite plugin that serves the patched client to the browser tests. */
export function browserConnection(): Plugin {
  return {
    name: "browser-connection",
    enforce: "pre",
    transform(code, id) {
      return CLIENT.test(id) ? { code: patchClient(code), map: null } : undefined;
    },
  };
}
