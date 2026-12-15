import { describe, expect, it } from "vitest";
import { allowancesOf, siteCodeOverrides, type SiteCodeBlock } from "../../oxlint.config.mts";
import { lintMadeUp } from "./oxlint";

// What oxlint.config.mts allows each of the site's files (siteCodeOverrides),
// on made-up blocks: every file allows nothing, lib/a/'s may read
// process.env, and a list drawn from both folders may write to the console.
// One file's name has brackets, as a dynamic route's has.
const BLOCKS: SiteCodeBlock[] = [
  { files: ["lib/**/*.ts"] },
  { files: ["lib/a/*.ts"], env: true },
  { files: ["lib/a/listed.ts", "lib/b/listed.ts"], console: true },
];
const FILES = ["lib/a/listed.ts", "lib/a/other.ts", "lib/a/[id].ts", "lib/b/listed.ts", "lib/b/other.ts"];

/** What Oxlint refuses of reading process.env and writing to the console, in each of FILES. */
function refused(): Record<string, string[]> {
  const code = `export const a = process.env.A;\nconsole.info(a);\n`;
  const found = lintMadeUp(
    { categories: { correctness: "off" }, overrides: siteCodeOverrides(BLOCKS, FILES) },
    Object.fromEntries(FILES.map((file) => [file, code])),
  );
  return Object.fromEntries(
    FILES.map((file) => [
      file,
      found
        .filter((finding) => finding.file === file && finding.rule === "site/no-restricted-syntax")
        .map((finding) => (finding.line === 1 ? "env" : "console")),
    ]),
  );
}

// Running oxlint on the made-up files takes over Vitest's five seconds on a loaded machine.
describe("each site file's allowances", { timeout: 60_000 }, () => {
  it("are what every block covering the file allows, together", () => {
    expect(allowancesOf(BLOCKS, "lib/a/listed.ts")).toEqual({ env: true, console: true });
    expect(allowancesOf(BLOCKS, "lib/b/listed.ts")).toEqual({ console: true });
    expect(allowancesOf(BLOCKS, "lib/b/other.ts")).toEqual({});
  });

  it("take the last service a block names", () => {
    const luma = { name: "Luma" } as SiteCodeBlock["service"];
    const stripe = { name: "Stripe" } as SiteCodeBlock["service"];
    const blocks = [
      { files: ["lib/*.ts"], service: luma },
      { files: ["lib/pay.ts"], service: stripe },
    ];
    expect(allowancesOf(blocks, "lib/pay.ts")).toEqual({ service: stripe });
    expect(siteCodeOverrides(blocks, ["lib/pay.ts", "lib/events.ts"])).toHaveLength(3);
  });

  it("let a listed file keep its folder's allowance as it gains the list's", () => {
    expect(refused()).toEqual({
      "lib/a/listed.ts": [],
      "lib/a/other.ts": ["console"],
      "lib/a/[id].ts": ["console"],
      "lib/b/listed.ts": ["env"],
      "lib/b/other.ts": ["env", "console"],
    });
  });

  it("are one override for each set some file has, after the first block's, naming its files", () => {
    const overrides = siteCodeOverrides([...BLOCKS, { files: ["lib/c/*.ts"], fetch: true }], FILES);
    expect(overrides.map((override) => override.files)).toEqual([
      ["lib/**/*.ts"],
      ["lib/a/listed.ts"],
      ["lib/a/other.ts", "lib/a/[[]id[]].ts"],
      ["lib/b/listed.ts"],
    ]);
  });
});
