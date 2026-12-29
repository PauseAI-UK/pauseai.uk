#!/usr/bin/env node
// Builds this checkout on fixture data and serves it, for the storyboard:
// Playwright's webServer runs it (playwright.config.ts), and so can you, to
// keep one server up between runs (docs/development.md).
//
//   node scripts/serve-fixture.mjs [--port <port>] [--parent <pid>]
//
// With --parent, as Playwright starts it, it stops its build or server and
// exits once that process has gone. Playwright stops it at the end of a
// run, but a run that's killed can't, and a server left behind holds the
// checkout's port for the next.
//
// By default on this checkout's own port (OWN_URL, tests/checkout.mjs). Every
// response names the checkout it was built from (FIXTURE_CHECKOUT,
// next.config.ts), so the storyboard can refuse another checkout's server, and
// the tree, so it can stop its own once the code has changed
// (scripts/fixture-server.mjs). The tree is taken before the build: a file
// changed while it builds makes the server out of date.
// The build gets a fresh database of its own, with the test MPs, for
// requests that carry no flow's cookie (tests/storyboard/fixtures.ts). Never
// the real one. `next build` directly, as scripts/serve-main.mjs builds main:
// `npm run build` runs the types and the unit tests first, which CI's
// other jobs already do.
import { execFileSync, spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { CHECKOUT_DIR, OUTBOX_DIR, OWN_URL, REQUESTS_DIR, SERVER_DATABASE } from "../tests/checkout.mjs";
import { fixtureEnv, loopbackOrigins, TEST_MP_EMAIL } from "../lib/server/fixtures/fixture-env.mjs";
import { workingTree } from "./fixture-server.mjs";
import { staleTypesHint } from "./gate.mjs";

/**
 * What to say when the build fails. Next writes its type errors to stdout,
 * which Playwright doesn't show, so the types are checked again here and
 * their errors written where it does: to stderr, with what to do when they
 * are all in types an earlier build left (staleTypesHint).
 */
function buildFailure() {
  let log = "";
  try {
    execFileSync("node_modules/.bin/tsc", ["--noEmit", "--pretty", "false"], { encoding: "utf8", stdio: "pipe" });
  } catch (error) {
    log = String(error.stdout);
  }
  if (!log.trim()) return "The build failed, and not on the types: its output is above.";
  return [log.trimEnd().split("\n").slice(0, 20).join("\n"), staleTypesHint(log)].filter(Boolean).join("\n");
}

const option = (name) => {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : process.argv[at + 1];
};
const port = option("--port") ?? new URL(OWN_URL).port;
const parent = option("--parent");

/** The build, then the server: what to stop when the parent has gone. */
let child;
if (parent) {
  setInterval(() => {
    try {
      process.kill(Number(parent), 0);
    } catch (error) {
      if (error.code === "EPERM") return;
      child?.kill("SIGTERM");
      process.exit(1);
    }
  }, 2000).unref();
}

const env = {
  ...process.env,
  // Each organisation but the first at a loopback address of its own, on the same port.
  ...fixtureEnv({
    outboxDir: OUTBOX_DIR,
    origin: `http://localhost:${port}`,
    origins: loopbackOrigins(`http://localhost:${port}`),
  }),
  FIXTURE_CHECKOUT: CHECKOUT_DIR,
  FIXTURE_TREE: workingTree(),
};
env.NETLIFY_DB_URL = execFileSync("node", ["scripts/fresh-database.mjs", SERVER_DATABASE, "--test-mp", TEST_MP_EMAIL], {
  encoding: "utf8",
}).trim();
// Spawned, not run synchronously, so the check on the parent runs while it builds.
child = spawn("node_modules/.bin/next", ["build"], { stdio: "inherit", env });
const built = await new Promise((done) => child.on("exit", (code) => done(code)));
if (built !== 0) {
  console.error(buildFailure());
  process.exit(built ?? 1);
}
// The server keeps the address of each request a flow makes (scripts/record-requests.mjs). Not the build,
// which answers none.
const serving = {
  ...env,
  STORYBOARD_REQUESTS_DIR: REQUESTS_DIR,
  NODE_OPTIONS: `${env.NODE_OPTIONS ?? ""} --import=${pathToFileURL("scripts/record-requests.mjs").href}`.trim(),
};
// Playwright's request client keeps an idle connection open as long as its
// flow lasts, and reuses it. Node's server closes one idle for 5 seconds, and
// a request sent on it as it closes is reset (ECONNRESET), which on a busy
// machine, slow to see the close, happens now and then. So the server keeps
// an idle connection longer than any flow lasts, and the client always closes
// first, as Next's docs advise for a proxy in front of it
// (node_modules/next/dist/docs/app/api-reference/cli/next.md).
const KEEP_ALIVE_MS = 10 * 60 * 1000;
// In this script's process group, which Playwright kills whole when the run
// ends, as Ctrl-C in a terminal does.
child = spawn("node_modules/.bin/next", ["start", "--port", port, "--keepAliveTimeout", String(KEEP_ALIVE_MS)], {
  env: serving,
  stdio: "inherit",
});
child.on("exit", (code) => process.exit(code ?? 0));
