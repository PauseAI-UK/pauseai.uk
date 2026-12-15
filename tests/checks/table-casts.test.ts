import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { SKIP_DIRS } from "@/scripts/skip-dirs.mjs";

// A table written out, such as the words for each status, is checked with
// `satisfies Record<Kind, …>`, which asks for every member, so a new one
// without its entry is a type error (docs/code-structure.md, "Kinds of a
// thing"). `as Record<…>` asks for none, so a member left out draws as
// "undefined". This fails on an object written out and cast to a Record.
// A table that's partial by design is cast to `Partial<Record<…>>`, whose
// lookups say they may find nothing, with the reason beside it.

/** The site's code: everything the server or a browser runs. */
const SITE = ["app", "components", "lib", "netlify"];

/** A Record, read off a cast's type. */
const RECORD = /^(Readonly<\s*)?Record</;

/** Each place in `text`, a file's code, that casts an object written out to a Record, as `file:line  code`. */
function casts(file: string, text: string): string[] {
  if (!text.includes("Record<")) return [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isAsExpression(node) &&
      ts.isObjectLiteralExpression(node.expression) &&
      RECORD.test(node.type.getText(source))
    )
      found.push(node.type);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found.map((node) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    return `${file}:${line + 1}  as ${node.getText(source).split("\n")[0]}`;
  });
}

/** Every file of the site's code but its tests, by its path from the repo's root. */
function siteFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : siteFiles(path);
    return /\.(tsx?|mjs)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [relative(process.cwd(), path)] : [];
  });
}

const INSTEAD =
  "Don't cast a table written out to a Record. Write `satisfies Record<Kind, …>`, so every member needs its entry; " +
  "or, for a table that's partial by design, `as Partial<Record<…>>`, with the reason beside it.";

describe("a table written out", () => {
  // Parsing every file that names a Record takes over Vitest's five seconds on a loaded CI runner.
  it("is never cast to a Record", { timeout: 60_000 }, () => {
    const files = SITE.flatMap(siteFiles);
    expect(files.length).toBeGreaterThan(100);
    expect(
      files.flatMap((file) => casts(file, readFileSync(file, "utf8"))),
      INSTEAD,
    ).toEqual([]);
  });

  it("would spot a cast of one to a Record", () => {
    const code = [
      'const a = { sent: "Sent" } as Record<string, string>;',
      'const b = { words: { sent: "Sent" } as Record<Status, string> };',
      "const c = { sent: 1 } as Readonly<Record<string, number>>;",
    ];
    expect(casts("a.ts", code.join("\n")).map((one) => one.split("  ")[0])).toEqual(
      code.map((_, i) => `a.ts:${i + 1}`),
    );
  });

  it("leaves alone a table that satisfies one, one partial by design, and what's read off unknown data", () => {
    const code = [
      'const a = { sent: "Sent" } satisfies Record<Status, string>;',
      'const b = { sent: "Sent" } as Partial<Record<string, string>>;',
      "const c = value as Record<string, unknown>;",
      "const d = Object.fromEntries(pairs) as Record<Status, number>;",
    ];
    expect(casts("a.ts", code.join("\n"))).toEqual([]);
  });
});
