import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { promiseAsValue } from "../../scripts/typecheck.mjs";

// The type check's refusal of a promise used where its value was meant
// (promiseAsValue in scripts/typecheck.mjs), on a made-up file in a
// program of its own.
describe("a promise used as a value", { timeout: 60_000 }, () => {
  it("is refused in Boolean() and on the left of ??, and neither its awaited value nor one that may be text is", () => {
    const code = [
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
    ];
    const folder = mkdtempSync(join(tmpdir(), "promise-as-value-"));
    try {
      const path = join(folder, "made-up.ts");
      writeFileSync(path, code.join("\n"));
      const program = ts.createProgram([path], {
        strict: true,
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
      });
      const file = program.getSourceFile(path)!;
      expect(
        promiseAsValue(program, file).map(({ node, kind }) => [
          file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
          kind,
        ]),
      ).toEqual([
        [3, "boolean"],
        [4, "nullish"],
        [5, "nullish"],
      ]);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
