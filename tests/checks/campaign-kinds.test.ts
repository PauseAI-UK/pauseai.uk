import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { SKIP_DIRS } from "@/scripts/skip-dirs.mjs";
import { CAMPAIGN_KINDS } from "@/lib/campaign-kinds";

// No code asks which kind of campaign it has by the kind's name, or by what
// stands for one (lib/campaign-kinds.ts; docs/code-structure.md, "Kinds of
// a thing"): it asks the kind's entry, kindHas() or kindsWith(), so a new
// kind needs only its entry. This fails on code anywhere else that compares
// a campaign's kind with one written out, `kind === "staff"` or
// `case "code":`, or in SQL, `c.kind = 'staff'`, and on a query that tells
// a campaign staff made by who made it, `created_by IS NOT NULL`. Setting a
// kind, as a test's row does, isn't asking which it is.

/** The site's code, and what tests share: everything that runs a query or draws a page. */
const SITE = ["app", "components", "lib", "netlify", "tests"];

/** The one file that may name them. */
const MODULE = "lib/campaign-kinds.ts";

const KINDS: readonly string[] = Object.keys(CAMPAIGN_KINDS);

/** Something named as a kind. */
const NAMED = /kind/i;

/** A kind compared with one written out, in SQL. */
const SQL_KIND = new RegExp(
  `\\bkind\\s*(?:=|<>|!=|(?:NOT\\s+)?IN\\b)\\s*(?:ANY\\s*)?\\(?\\s*(?:ARRAY\\s*\\[\\s*)?'\\{?(?:${KINDS.join("|")})\\b`,
  "i",
);

/** A campaign told apart by who made it, in SQL. */
const SQL_MADE =
  /\bcampaigns\b[\s\S]*\bcreated_by\s+IS\s+(?:NOT\s+)?NULL|\bcreated_by\s+IS\s+(?:NOT\s+)?NULL[\s\S]*\bcampaigns\b/i;

const COMPARING = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
]);

/** Words without one of which no code can ask a campaign's kind, so a file without any needn't be parsed. */
const MENTIONS = /campaign/i;

/** Each place in `text`, a file's code, that asks a campaign's kind by its name, as `file:line  code`. */
function comparisons(file: string, text: string): string[] {
  if (!MENTIONS.test(text)) return [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  /** Whether `node` is a kind's name written out, compared with something named as a kind. */
  const naming = (node: ts.Node, against: ts.Node) =>
    ts.isStringLiteralLike(node) && KINDS.includes(node.text) && NAMED.test(against.getText(source));
  const found: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isBinaryExpression(node) && COMPARING.has(node.operatorToken.kind)) {
      if (naming(node.left, node.right) || naming(node.right, node.left)) found.push(node);
    } else if (ts.isCaseClause(node) && naming(node.expression, node.parent.parent.expression)) found.push(node);
    else if (
      (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) &&
      (SQL_KIND.test(node.getText(source)) || SQL_MADE.test(node.getText(source)))
    )
      found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found.map((node) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    return `${file}:${line + 1}  ${node.getText(source).split("\n")[0]}`;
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
  "Don't compare a campaign's kind with its name, or tell a campaign staff made by its created_by. Ask the kind's " +
  "entry in lib/campaign-kinds.ts: kindHas(kind, fact) for one, kindsWith(fact) for a query's list (kind = ANY($1)). " +
  "If what the code needs isn't a fact there, add it to CAMPAIGN_KINDS, for every kind.";

describe("asking a campaign's kind by its name", () => {
  // Parsing every file that names a campaign takes over Vitest's five seconds on a loaded CI runner.
  it("happens nowhere but in the kinds' own module", { timeout: 60_000 }, () => {
    const files = SITE.flatMap(siteFiles).filter((file) => file !== MODULE);
    expect(files.length).toBeGreaterThan(100);
    expect(
      files.flatMap((file) => comparisons(file, readFileSync(file, "utf8"))),
      INSTEAD,
    ).toEqual([]);
  });

  it("would spot each way of asking which kind a campaign is", () => {
    const code = [
      'if (campaign.kind === "staff") a();',
      'if ("code" !== row.kind) a();',
      'if (kind != "pauseai-info") a();',
      'switch (campaign.kind) { case "code": a(); }',
      "query(\"SELECT 1 FROM campaigns c WHERE c.kind = 'staff'\");",
      "query(`SELECT 1 FROM campaigns WHERE kind <> 'code' AND slug = ${slug}`);",
      "query(\"SELECT 1 FROM campaigns WHERE kind IN ('code', 'staff')\");",
      "query(\"SELECT 1 FROM campaigns WHERE kind = ANY('{code,staff}')\");",
      'query("SELECT slug FROM campaigns WHERE created_by IS NOT NULL");',
      "query(`DELETE FROM campaigns WHERE slug = ${slug} AND created_by IS NULL`);",
    ];
    expect(comparisons("a.ts", code.join("\n")).map((one) => one.split("  ")[0])).toEqual(
      code.map((_, i) => `a.ts:${i + 1}`),
    );
  });

  it("leaves alone what sets a kind, asks its entry, or compares something else with a word it shares", () => {
    const code = [
      'const row = { slug: "stop", kind: "staff" };',
      'if (kindHas(campaign.kind, "sitePage")) a();',
      'query("SELECT 1 FROM campaigns WHERE kind = ANY($1)", [kindsWith("editable")]);',
      'if (opt.source === "staff") a();',
      'if (campaign.slug === "code") a();',
      'query("SELECT 1 FROM mailings WHERE created_by IS NOT NULL");',
      "query(\"INSERT INTO campaigns (slug, title, kind) VALUES ($1, $2, 'staff')\");",
    ];
    expect(comparisons("campaign.ts", code.join("\n"))).toEqual([]);
  });
});
