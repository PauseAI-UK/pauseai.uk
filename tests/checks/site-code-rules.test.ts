import { ESLint, type Linter } from "eslint";
import { describe, expect, it } from "vitest";
import { allowancesOf, siteCodeConfigs, TYPED_RULES_OFF } from "../../eslint.config.mjs";

// What eslint.config.mjs allows each of the site's files (siteCodeConfigs),
// on made-up blocks: every file allows nothing, lib/a/'s may read
// process.env, and a list drawn from both folders may write to the console.
const BLOCKS = [
  { files: ["lib/**/*.ts"] },
  { files: ["lib/a/*.ts"], env: true },
  { files: ["lib/a/listed.ts", "lib/b/listed.ts"], console: true },
];
const FILES = ["lib/a/listed.ts", "lib/a/other.ts", "lib/b/listed.ts", "lib/b/other.ts"];

// ESLint matches a file by a function of its path too, which its types leave out.
const configs = siteCodeConfigs(BLOCKS, FILES, process.cwd()) as unknown as Linter.Config[];

const eslint = new ESLint({
  overrideConfig: [
    ...configs,
    // Made-up files have no types to check.
    {
      files: ["**/*.{ts,tsx}"],
      languageOptions: { parserOptions: { projectService: false } },
      rules: TYPED_RULES_OFF as Linter.RulesRecord,
    },
  ],
});

/** What ESLint refuses of reading process.env and writing to the console, in a file at `path`. */
async function refused(path: string): Promise<string[]> {
  const [result] = await eslint.lintText(`export const a = process.env.A;\nconsole.info(a);\n`, { filePath: path });
  return result.messages
    .filter((message) => message.ruleId === "no-restricted-syntax")
    .map((message) => (message.line === 1 ? "env" : "console"));
}

describe("each site file's allowances", () => {
  it("are what every block covering the file allows, together", () => {
    expect(allowancesOf(BLOCKS, "lib/a/listed.ts")).toEqual({ env: true, console: true });
    expect(allowancesOf(BLOCKS, "lib/b/listed.ts")).toEqual({ console: true });
    expect(allowancesOf(BLOCKS, "lib/b/other.ts")).toEqual({});
  });

  it("take the last service a block names", () => {
    const luma = { name: "Luma" };
    const stripe = { name: "Stripe" };
    const blocks = [
      { files: ["lib/*.ts"], service: luma },
      { files: ["lib/pay.ts"], service: stripe },
    ];
    expect(allowancesOf(blocks, "lib/pay.ts")).toEqual({ service: stripe });
    expect(siteCodeConfigs(blocks, ["lib/pay.ts", "lib/events.ts"], "/repo")).toHaveLength(3);
  });

  it("let a listed file keep its folder's allowance as it gains the list's", async () => {
    expect(await refused("lib/a/listed.ts")).toEqual([]);
    expect(await refused("lib/a/other.ts")).toEqual(["console"]);
    expect(await refused("lib/b/listed.ts")).toEqual(["env"]);
    expect(await refused("lib/b/other.ts")).toEqual(["env", "console"]);
  });

  it("give a new file whose allowances another file has those, and one whose none has, nothing", async () => {
    expect(await refused("lib/a/new.ts")).toEqual(["console"]);
    // The first block, and one for each set a file has: no file is in lib/c/ yet.
    expect(siteCodeConfigs([...BLOCKS, { files: ["lib/c/*.ts"], fetch: true }], FILES, process.cwd())).toHaveLength(4);
  });
});
