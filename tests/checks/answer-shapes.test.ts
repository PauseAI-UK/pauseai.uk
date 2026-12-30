import * as ts from "typescript/ast";
import { expect, it } from "vitest";
import { siteSources } from "./server-code";
import { parse, repoPath } from "../../scripts/parse.mjs";

// A field a service may leave out of an answer has a comment in its shape
// saying when it does (docs/code-rules.md, "Outside services"), so nobody
// makes a field optional to quiet a failure: one the service has renamed
// would then read as empty. This finds each field that's optional(),
// nullish() or unknown() in a file that describes shapes with zod, and
// fails on one with no comment. A comment covers its own field, those in it
// if it can be left out itself, and the ones straight after it that can be
// left out too, up to the next that can't.

const LEFT_OUT = new Set(["optional", "nullish", "partial", "unknown"]);

/** Whether `field`'s own shape, leaving aside the fields in it, can be left out. */
function canBeLeftOut(field: ts.Node): boolean {
  let found = false;
  const visit = (node: ts.Node) => {
    if (ts.isPropertyAssignment(node) && node !== field) return;
    if (ts.isPropertyAccessExpression(node) && LEFT_OUT.has(node.name.text)) found = true;
    node.forEachChild(visit);
  };
  visit(field);
  return found;
}

/** Whether there's a comment before `field`, after it on its line, or inside it but not in a field of its own. */
function hasComment(field: ts.Node, text: string): boolean {
  const before = ts.getLeadingCommentRanges(text, field.getFullStart()) ?? [];
  const own = text
    .slice(field.getStart(), field.end)
    .split("\n")
    .some((line) => /^\s*\/[/*]/.test(line));
  return before.length > 0 || own;
}

/** The fields of `file` that can be left out and have no comment to say when, as "file:line". */
function unexplained(file: ts.SourceFile): string[] {
  const text = file.getFullText();
  const missing: string[] = [];
  const visit = (node: ts.Node, covered: boolean): void => {
    if (!ts.isObjectLiteralExpression(node)) return void node.forEachChild((child) => visit(child, covered));
    let before = covered;
    for (const field of node.properties) {
      const leftOut = canBeLeftOut(field);
      const explained = leftOut && (before || hasComment(field, text));
      if (leftOut && !explained) {
        missing.push(`${repoPath(file)}:${file.getLineAndCharacterOfPosition(field.getStart()).line + 1}`);
      }
      field.forEachChild((child) => visit(child, explained));
      before = covered || explained;
    }
  };
  visit(file, false);
  return missing;
}

it("says in every shape when a service leaves out a field that's optional", () => {
  const shapes = siteSources('from "zod"');
  // The services' shapes are found, so the rule has something to hold.
  expect(shapes.map((file) => repoPath(file))).toContain("lib/server/outside-services/stripe.server.ts");
  expect(shapes.flatMap(unexplained)).toEqual([]);
});

it("finds an optional field with no comment, and takes one for the field, those in it and those straight after", () => {
  const shape = (...lines: string[]) =>
    unexplained(parse("a.ts", ['import { z } from "zod";', "const A = z.object({", ...lines, "});"].join("\n")));
  expect(shape("  a: z.string(),", "  b: z.string().optional(),")).toEqual(["a.ts:4"]);
  expect(
    shape("  // None for a guest.", "  a: z.object({ b: z.string().nullish() }).optional(),", "  c: z.unknown(),"),
  ).toEqual([]);
  expect(
    shape("  // None for a guest.", "  a: z.string().optional(),", "  b: z.string(),", "  c: z.string().optional(),"),
  ).toEqual(["a.ts:6"]);
  // A comment on a field that's always there explains nothing of one in it.
  expect(shape("  // Who it is.", "  a: z.object({ b: z.string().optional() }),")).toEqual(["a.ts:4"]);
});
