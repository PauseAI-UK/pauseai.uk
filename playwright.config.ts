import os from "node:os";
import { defineConfig, devices } from "@playwright/test";
import { LOCAL_URL } from "./tests/checkout.mjs";

// The storyboard (tests/storyboard/, docs/testing.md): one suite that drives
// the site's flows end to end on fixture data. Two ways to run it:
//
// - `npm run test:storyboard`, the gate, here and in CI: the desktop project
//   runs every flow, the phone project only those tagged @phone, and no
//   screenshots are taken.
// - `npm run storyboard` (scripts/storyboard.mjs), the review: both projects
//   run every flow with screenshots (STORYBOARD_SHOTS=1), and the reporter
//   (tests/storyboard/report/) makes the page, each frame beside main's.
const SHOTS = process.env.STORYBOARD_SHOTS === "1";

// The review's `--this-suite-on-main` runs this branch's flows against
// main's build (STORYBOARD_ON_MAIN=1), where a flow may press something
// main doesn't have.
const ON_MAIN = process.env.STORYBOARD_ON_MAIN === "1";

// Set here, before the workers start, so the tests inherit it.
process.env.LOCAL_URL = LOCAL_URL;
const LOCAL_PORT = new URL(LOCAL_URL).port || "3000";

export default defineConfig({
  testDir: "./tests/storyboard",
  // Only the sections: report/*.test.ts are Vitest's.
  testMatch: /\.spec\.ts$/,
  // Every flow stands alone, on its own database, so they can run in any
  // order and alongside each other.
  fullyParallel: true,
  // Playwright's default is half the cores, which is 2 on GitHub's standard
  // 4-core runner. CI uses 3 there, leaving a core for the server and the
  // database. Anywhere else, the default.
  workers: process.env.CI && os.cpus().length === 4 ? 3 : undefined,
  forbidOnly: !!process.env.CI,
  // A flaky flow is fixed, not retried (docs/testing.md).
  retries: 0,
  // The terminal, Playwright's own report (traces), the storyboard's, how
  // far the run is, for anything outside it (docs/testing.md, "The
  // storyboard's progress"), and each flow's time, for CI's parts.
  reporter: [
    ["list"],
    ["html", { open: "never" }],
    ["./tests/storyboard/report/reporter.ts"],
    ["./tests/storyboard/report/progress.ts"],
    ["./tests/storyboard/report/opened.ts"],
  ],
  // Playwright empties this before every run. The storyboard's page and
  // pictures are beside it in test-results/storyboard, so a gate run after a
  // review leaves the review alone.
  outputDir: "test-results/playwright",
  globalSetup: "./tests/storyboard/global-setup.ts",
  globalTeardown: "./tests/storyboard/global-teardown.ts",
  // The homepage takes a while to load and hydrate in this harness, so the
  // 30s default leaves no headroom for the checks after it.
  timeout: 60_000,
  // A check waits up to 15 seconds for what a step's server work brings: a
  // letter sent and its page shown, a draft made and opened. The 5s default
  // is often enough, but not in a review, with the workers and both servers
  // sharing a busy machine. A state that never comes still fails, a little
  // later.
  expect: { timeout: 15_000 },
  use: {
    // A failed flow's trace: each step, its error, the console and the
    // requests, for `npm run test:report`. Every flow records one, and a flow
    // that passes throws it away. It leaves out the screen recording and the
    // copy of the page at each step, which take over a quarter of the run's
    // CPU and seldom say more than the steps do: rerun the flow with
    // `--trace on` for them (docs/testing.md, "Running it").
    trace: { mode: "retain-on-failure", screenshots: false, snapshots: false },
    // On main's build, a press or a fill gives up after ten seconds, where
    // it would otherwise wait out the flow's whole minute for something main
    // lacks. The flows' long waits are checks with times of their own, which
    // this leaves alone.
    ...(ON_MAIN ? { actionTimeout: 10_000 } : {}),
    // Chrome takes shortcuts that make a frame depend on what it happened to
    // draw before, so a frame differed from run to run (the attachment
    // thumbnails on a phone). These turn them off, as Toucan does
    // (git.sr.ht/~frabcus/toucan, platform/snapshots/kit.ts): text
    // antialiased the same however the page was composited; a changed tile
    // redrawn whole, not in part; no tile painted before its images decode;
    // and no low-resolution tiles drawn first while scrolling.
    launchOptions: {
      args: [
        "--disable-lcd-text",
        "--disable-font-subpixel-positioning",
        "--disable-partial-raster",
        "--disable-checker-imaging",
        "--disable-low-res-tiling",
      ],
    },
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
      grepInvert: /@phone-only/,
    },
    {
      name: "phone",
      // Chromium at an iPhone's size and touch settings, so it can share the
      // one installed browser.
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
      grep: SHOTS ? undefined : /@phone/,
      grepInvert: /@desktop-only/,
    },
  ],
  webServer: {
    // The config is read in Playwright's own process: the server stops once that has gone, as when a run is killed.
    command: `node scripts/serve-fixture.mjs --port ${LOCAL_PORT} --parent ${process.pid}`,
    url: LOCAL_URL,
    reuseExistingServer: !process.env.CI,
    // CI always builds from cold (reuseExistingServer is off there), and a
    // cold `next build` on a runner is slower than on a warm laptop; so is
    // one here after a rebase empties the build's cache, on a busy machine.
    timeout: 15 * 60_000,
  },
});
