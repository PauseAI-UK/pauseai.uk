import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { SKIP_DIRS } from "@/scripts/skip-dirs.mjs";
import { IMPORT_JOBS } from "@/lib/import-runs";

// No code asks which job it has by the job's name. What differs between
// jobs is a field of each one's declaration (JOBS in lib/import-runs.ts),
// or an entry of a table that has to name every job (RUNS in
// lib/jobs/jobs.server.ts, VIEWS in Run.tsx), so a new job is asked each
// thing as it's added, by the compiler. A comparison with a name leaves
// the new job to fall through to whatever the code does for the rest. This
// fails on the site's code that compares something with a job's name
// written out: with ===, !==, == or !=, as a `case`, or by asking whether a
// list of names written in place includes it.

/** The site's code: everything the server or a browser runs. */
const SITE = ["app", "components", "lib", "netlify"];

/**
 * The files that may compare a job by its name, each with why. None does:
 * a file that seems to need to wants a field in the job's declaration
 * instead.
 */
const ALLOWED: readonly string[] = [];

const COMPARING = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
]);

const NAMES: ReadonlySet<string> = new Set(IMPORT_JOBS);

/** Without a job's name in it, a file can't compare one, so it needn't be parsed. */
const MENTIONS = new RegExp(IMPORT_JOBS.join("|"));

/** Each place in `text`, a file's code, that compares something with a job's name, as `file:line  code`. */
function comparisons(file: string, text: string): string[] {
  if (!MENTIONS.test(text)) return [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const named = (node: ts.Node) => ts.isStringLiteralLike(node) && NAMES.has(node.text);
  const found: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isBinaryExpression(node) && COMPARING.has(node.operatorToken.kind)) {
      if (named(node.left) || named(node.right)) found.push(node);
    } else if (ts.isCaseClause(node) && named(node.expression)) found.push(node);
    else if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "includes" &&
      ts.isArrayLiteralExpression(node.expression.expression) &&
      node.expression.expression.elements.some(named)
    )
      found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found.map((node) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    return `${file}:${line + 1}  ${node.getText(source)}`;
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

describe("comparing a job by its name", () => {
  it("happens nowhere in the site's code: what differs between jobs is in each one's declaration", () => {
    const files = SITE.flatMap(siteFiles).filter((file) => !ALLOWED.includes(file));
    expect(files.length).toBeGreaterThan(100);
    expect(
      files.flatMap((file) => comparisons(file, readFileSync(file, "utf8"))),
      "Add a field to the job's declaration (JOBS in lib/import-runs.ts), or a table with an entry for every job, and read that",
    ).toEqual([]);
  });

  it("would spot each way of asking which job it is", () => {
    const code = [
      'if (run.job === "import-luma") a();',
      'if ("send-mailings" !== job) a();',
      'if (job == "tidy-logs") a();',
      'switch (run.job) { case "read-gmail": a(); }',
      'if (["import-luma", "tidy-logs"].includes(job)) a();',
      "if (job === `import-press`) a();",
    ];
    expect(comparisons("a.ts", code.join("\n")).map((one) => one.split("  ")[0])).toEqual(
      code.map((_, i) => `a.ts:${i + 1}`),
    );
  });

  it("leaves alone a job named as a key, an argument or a value, and a comparison of two jobs it was handed", () => {
    const code = [
      'const RUNS = { "import-luma": (by) => importLuma(by) };',
      'const JOB = "send-mailings";',
      'startJobFunction({ job: "import-luma", org: id });',
      "const found = running.find((run) => run.job === job);",
      'if (slug === "luma") a();',
      'if (schedules.includes("nightly")) a();',
      'const jobs = ["tidy-logs", "import-luma"];',
    ];
    expect(comparisons("a.ts", code.join("\n"))).toEqual([]);
  });
});
