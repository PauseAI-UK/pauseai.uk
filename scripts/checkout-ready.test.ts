import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { behind, behindIn, browsersMissing, emptied, notOnPath, postgresCommands } from "./checkout-ready.mjs";

describe("behind", () => {
  it("finds a package installed at another version than the lockfile's, or not at all", () => {
    expect(
      behind(
        {
          "": {},
          "node_modules/vitest": { version: "5.1.0" },
          "node_modules/pg": { version: "8.23.1" },
          "node_modules/jszip": { version: "3.10.2" },
        },
        { "node_modules/vitest": { version: "5.0.5" }, "node_modules/pg": { version: "8.23.1" } },
      ),
    ).toEqual(["vitest: 5.0.5, locked 5.1.0", "jszip: none, locked 3.10.2"]);
  });

  it("leaves out an optional package not installed, as one for another platform", () => {
    expect(behind({ "node_modules/@esbuild/darwin-arm64": { version: "1.0.0", optional: true } }, {})).toEqual([]);
  });
});

describe("behindIn", () => {
  let root: string;
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("reads the checkout's lockfile and what npm installed, and says when nothing is", () => {
    root = mkdtempSync(join(tmpdir(), "checkout-ready-"));
    const lock = { packages: { "node_modules/pg": { version: "8.23.1" } } };
    writeFileSync(join(root, "package-lock.json"), JSON.stringify(lock));
    expect(behindIn(root)).toEqual(["node_modules: none installed"]);
    mkdirSync(join(root, "node_modules"));
    writeFileSync(join(root, "node_modules/.package-lock.json"), JSON.stringify(lock));
    expect(behindIn(root)).toEqual([]);
    // Its record says it's there, and its files aren't.
    expect(emptied(root)).toEqual(["pg: installed, but its files have gone"]);
    mkdirSync(join(root, "node_modules/pg"));
    writeFileSync(join(root, "node_modules/pg/package.json"), "{}");
    expect(emptied(root)).toEqual([]);
  });
});

describe("notOnPath", () => {
  it("finds the commands no folder on the path can run", () => {
    const dir = mkdtempSync(join(tmpdir(), "checkout-ready-path-"));
    try {
      writeFileSync(join(dir, "psql"), "", { mode: 0o755 });
      writeFileSync(join(dir, "initdb"), "", { mode: 0o644 });
      expect(notOnPath(["psql", "initdb", "pg_ctl"], `/nowhere:${dir}`)).toEqual(["initdb", "pg_ctl"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("asks for what starts a server only where none is named", () => {
    expect(postgresCommands(false)).toEqual(["psql", "initdb", "pg_ctl"]);
    expect(postgresCommands(true)).toEqual(["psql"]);
  });
});

describe("browsersMissing", () => {
  it("reads where each browser goes from Playwright's own list, and names those not there", () => {
    const listed = `Chrome for Testing 1.2 (playwright chromium v1)
  Install location:    /cache/chromium-1
  Download url:        https://example.com/a.zip

Firefox 3 (playwright firefox v2)
  Install location:    /cache/firefox-2
`;
    expect(browsersMissing(listed, (path) => path === "/cache/chromium-1")).toEqual(["Firefox 3"]);
    expect(browsersMissing(listed, () => true)).toEqual([]);
  });
});
