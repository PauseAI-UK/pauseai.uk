import { ESLint, type Linter } from "eslint";
import { describe, expect, it } from "vitest";
import { TYPED_RULES_OFF } from "../../eslint.config.mjs";

// The rule that keeps fixed waits out of the storyboard's flows
// (FIXED_WAIT_RULES in eslint.config.mjs), on made-up lines in the files it
// covers and one it leaves out.
const eslint = new ESLint({
  overrideConfig: [
    // Made-up lines have no types to check.
    {
      files: ["**/*.ts"],
      languageOptions: { parserOptions: { projectService: false } },
      rules: TYPED_RULES_OFF as Linter.RulesRecord,
    },
  ],
});

/** Whether ESLint refuses `line` in a file at `path` as a fixed wait. */
async function refused(path: string, line: string): Promise<boolean> {
  const [result] = await eslint.lintText(`export async function f(page: any) {\n  ${line}\n}\n`, { filePath: path });
  return result.messages.some((message) => /^Wait for what the page does/.test(message.message));
}

const FLOW = "tests/storyboard/made-up.spec.ts";

describe("fixed waits in the storyboard", () => {
  it("refuses Playwright's waitForTimeout", async () => {
    expect(await refused(FLOW, "await page.waitForTimeout(100);")).toBe(true);
  });

  it("refuses a timer with a delay, in the flow or in the page", async () => {
    expect(await refused(FLOW, "await new Promise((done) => setTimeout(done, 100));")).toBe(true);
    expect(await refused(FLOW, "await page.evaluate(() => new Promise((done) => setTimeout(done, 25)));")).toBe(true);
  });

  it("refuses it in the steps flows share", async () => {
    expect(await refused("tests/storyboard/made-up-steps.ts", "await page.waitForTimeout(100);")).toBe(true);
    expect(await refused("tests/storyboard/editor-steps.ts", "await page.waitForTimeout(100);")).toBe(true);
  });

  it("allows a timer with no delay, which waits only for the tasks already queued", async () => {
    expect(await refused(FLOW, "await new Promise((done) => setTimeout(done));")).toBe(false);
    expect(await refused(FLOW, "await new Promise((done) => setTimeout(done, 0));")).toBe(false);
  });

  it("allows waits in settle.ts, whose helpers poll", async () => {
    expect(await refused("tests/storyboard/settle.ts", "await page.waitForTimeout(50);")).toBe(false);
  });
});
