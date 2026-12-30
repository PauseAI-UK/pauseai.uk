import { globSync } from "node:fs";
import { expect, it } from "vitest";
import { BROWSER_PACKAGES } from "../browser-packages.mts";
import { reached } from "./reached";

// Every package a component test loads in the browser is in BROWSER_PACKAGES
// (tests/browser-packages.mts), so Vite bundles it before the run.

/** What a test's page loads that Vite never bundles, and why. */
const NOT_BUNDLED = new Set([
  "vitest", // the runner's own
  "vitest/browser",
  "server-only", // vitest.config.mts gives it an empty file
]);

/** Whether `text`, a file's code, only ever loads `spec` by an import() as it runs. */
const onlyAsItRuns = (text: string, spec: string) =>
  text.includes(`import("${spec}")`) && !text.includes(`from "${spec}"`);

it("every package the component tests load is bundled before they run", { timeout: 60_000 }, () => {
  const tests = globSync("{app,components,lib}/**/*.browser.test.{ts,tsx}");
  expect(tests.length).toBeGreaterThan(100);
  // Server code that a component's module brings with it loads the database and the request only as it runs, which it never does here.
  const files = reached(
    ["tests/vitest.setup.browser.tsx", ...tests],
    (file, text, spec) => !(/\.server\.tsx?$/.test(file) && onlyAsItRuns(text, spec)),
  );
  const missing = new Map<string, string>();
  for (const [file, specs] of files)
    for (const spec of specs)
      if (!/^(\.|@\/)/.test(spec) && !BROWSER_PACKAGES.includes(spec) && !NOT_BUNDLED.has(spec))
        missing.set(spec, file);
  expect([...missing].map(([spec, file]) => `${spec}, which ${file} imports: add it to BROWSER_PACKAGES`)).toEqual([]);
});
