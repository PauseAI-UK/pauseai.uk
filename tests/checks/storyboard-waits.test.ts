import { describe, expect, it } from "vitest";
import config from "../../oxlint.config.mts";
import { lintMadeUp } from "./oxlint";

// The rule that keeps fixed waits out of the storyboard's flows
// (FIXED_WAIT_RULES in oxlint.config.mts), on made-up lines in the files it
// covers and one it leaves out, all linted at once.
const FLOW = "tests/storyboard/made-up.spec.ts";
const CASES: [path: string, line: string][] = [
  [FLOW, "await page.waitForTimeout(100);"],
  [FLOW, "await new Promise((done) => setTimeout(done, 100));"],
  [FLOW, "await page.evaluate(() => new Promise((done) => setTimeout(done, 25)));"],
  ["tests/storyboard/made-up-steps.ts", "await page.waitForTimeout(100);"],
  ["tests/storyboard/editor-steps.ts", "await page.waitForTimeout(100);"],
  [FLOW, "await new Promise((done) => setTimeout(done));"],
  [FLOW, "await new Promise((done) => setTimeout(done, 0));"],
  ["tests/storyboard/settle.ts", "await page.waitForTimeout(50);"],
];

/** Whether Oxlint refuses each of CASES as a fixed wait, by its place in CASES. */
function refusals(): boolean[] {
  const files: Record<string, string> = {};
  for (const [index, [path, line]] of CASES.entries())
    files[path] = `${files[path] ?? ""}export async function f${index}(page: any) {\n  ${line}\n}\n`;
  const found = lintMadeUp(config, files).filter((finding) => /^Wait for what the page does/.test(finding.message));
  return CASES.map(([path], index) => {
    const before = CASES.slice(0, index).filter(([other]) => other === path).length;
    return found.some((finding) => finding.file === path && finding.line === before * 3 + 2);
  });
}

describe("fixed waits in the storyboard", () => {
  const refused = refusals();

  it("refuses Playwright's waitForTimeout", () => {
    expect(refused[0]).toBe(true);
  });

  it("refuses a timer with a delay, in the flow or in the page", () => {
    expect(refused.slice(1, 3)).toEqual([true, true]);
  });

  it("refuses it in the steps flows share", () => {
    expect(refused.slice(3, 5)).toEqual([true, true]);
  });

  it("allows a timer with no delay, which waits only for the tasks already queued", () => {
    expect(refused.slice(5, 7)).toEqual([false, false]);
  });

  it("allows waits in settle.ts, whose helpers poll", () => {
    expect(refused[7]).toBe(false);
  });
});
