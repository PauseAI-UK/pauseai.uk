import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ALLIANCE_HOST } from "@/lib/site-hosts";

// March to Freeze AI's address is written once, in its organisation's entry
// (lib/organisations.ts), as it has changed before. All other code, tests
// among it, takes it from there: ALLIANCE_HOST and ALLIANCE_ORIGIN
// (lib/site-hosts.ts). This fails on the address written out anywhere else,
// in a string, a comment or a pattern, in any case. The docs may say it.
const ROOT = join(__dirname, "..", "..");

/** The files that write it out, as they can't read the entry, each with why. */
const WRITES_IT: Record<string, string> = {
  "lib/organisations.ts": "the entry itself",
  "lib/server/fixtures/fixture-env.mjs":
    "run by Node alone, which can't load the entry; lib/site-hosts.test.ts compares the two",
  "tests/fixtures/staff-data-linked.sql": "SQL: the sender of a sent broadcast in the fixture data",
};

/** Whether `text` has the address written out, its dots escaped or not. */
const hasIt = (text: string) => text.replaceAll("\\", "").toLowerCase().includes(ALLIANCE_HOST);

/** The repo's code, but the migrations, which are fixed once pushed. */
const CODE = [
  "*.{ts,mts,mjs,json}",
  "{app,backup,components,lib,netlify/functions,scripts,styles,tests}/**/*.{ts,tsx,mts,mjs,sql,json,css}",
].flatMap((pattern) => globSync(pattern, { cwd: ROOT, exclude: (path) => path.split("/").includes("node_modules") }));

describe("March to Freeze AI's address", () => {
  it("is written out only in its entry, and where that can't be read", () => {
    expect(CODE.length).toBeGreaterThan(1000);
    const found = CODE.filter((file) => hasIt(readFileSync(join(ROOT, file), "utf8")));
    expect(
      found.filter((file) => !(file in WRITES_IT)),
      "Take the address from ALLIANCE_HOST or ALLIANCE_ORIGIN (lib/site-hosts.ts).",
    ).toEqual([]);
    expect(Object.keys(WRITES_IT).filter((file) => !found.includes(file))).toEqual([]);
  });

  it("is seen in a pattern, in any case, and within an email address", () => {
    expect(hasIt(`/https:\\/\\/${ALLIANCE_HOST.replaceAll(".", "\\.")}/`)).toBe(true);
    expect(hasIt(`"Hello@${ALLIANCE_HOST.toUpperCase()}"`)).toBe(true);
    expect(hasIt("${ALLIANCE_ORIGIN}/privacy")).toBe(false);
  });
});
