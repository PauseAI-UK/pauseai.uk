import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { staleTypesHint } from "../../scripts/gate.mjs";
import { PROMISE_AS_VALUE, typeErrors } from "../../scripts/typecheck.mjs";

// The type check (scripts/typecheck.mjs), on a made-up file in a project of
// its own: its refusal of a promise used where its value was meant, and how
// it prints what it finds.
describe("the type check", { timeout: 60_000 }, () => {
  let folder: string;
  const check = (code: string[], colour?: boolean) => {
    writeFileSync(join(folder, "made-up.ts"), code.join("\n"));
    return typeErrors(join(folder, "tsconfig.json"), colour);
  };
  /** Each error's line and what it says, from the plain output. */
  const found = (log: string) =>
    [...log.matchAll(/made-up\.ts\((\d+),\d+\): error TS\d+: (.*)$/gm)].map(([, line, text]) => [Number(line), text]);

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "promise-as-value-"));
    const compilerOptions = { strict: true, noEmit: true, target: "es2022", module: "esnext", types: [] };
    writeFileSync(join(folder, "tsconfig.json"), JSON.stringify({ compilerOptions, include: ["*.ts"] }));
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  it("refuses a promise in Boolean() and on the left of ??, but neither its awaited value nor one that may be text", () => {
    const log = check([
      'async function later(): Promise<string | undefined> { return "a"; }',
      "const maybe = Math.random() > 1 ? later() : undefined;",
      "export const always = Boolean(later());",
      'export const never = later() ?? "";',
      'export const either = maybe ?? "";',
      "export const known = Boolean(await later());",
      'export const fallback = (await later()) ?? "";',
      'export const plain = Boolean("x");',
      'const node = Math.random() > 1 ? later() : "text";',
      'export const mixed = node ?? "";',
      "export const any = Boolean(node);",
    ]);
    expect(found(log)).toEqual([
      [3, `${PROMISE_AS_VALUE.boolean} (promise-as-value)`],
      [4, `${PROMISE_AS_VALUE.nullish} (promise-as-value)`],
      [5, `${PROMISE_AS_VALUE.nullish} (promise-as-value)`],
    ]);
  });

  it("finds TypeScript's own errors, and says nothing of code with none", () => {
    expect(found(check(['export const count: number = "a";']))).toEqual([
      [1, "Type 'string' is not assignable to type 'number'."],
    ]);
    expect(check(["export const count: number = 1;"])).toBe("");
  });

  it("shows the line of code in colour", () => {
    const log = check(["const later = Promise.resolve(1);", "export const always = Boolean(later);"], true);
    expect(log).toContain("export const always = Boolean(later);");
    expect(log).toContain("~".repeat("Boolean(later)".length));
  });

  it("prints errors in generated types as the gate's hint about stale ones reads them", () => {
    const log = check(['export const count: number = "a";']).replace(/^.*made-up\.ts/m, ".next/types/validator.ts");
    expect(staleTypesHint(log)).toContain("(.next/types)");
  });
});
