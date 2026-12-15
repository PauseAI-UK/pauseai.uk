import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { SKIP_DIRS } from "@/scripts/skip-dirs.mjs";
import { BODIES, HOUSES } from "@/lib/politician-houses";

// No code asks which house or which body it has by its name
// (lib/politician-houses.ts; docs/code-structure.md, "Kinds of a thing"):
// it reads what it needs from the house's or the body's entry, so a new
// one needs only its entries. This fails on the
// site's code that compares a house or a body with its name written out:
// `house === "commons"`, `case "lords":`, `house !== "other"`, or in a
// query's SQL, `p.house = 'commons'`. Setting a house, as a parser does for
// each member it reads, isn't asking which it is.

/** The site's code: everything the server or a browser runs. */
const SITE = ["app", "components", "lib", "netlify"];

/** The files that compare one all the same, each with why, and what it compares. */
const ALLOWED: Record<string, string> = {
  // The MPs a supporter can be given, in SQL: supporters' own query, of the houses a postcode finds.
  "lib/supporters/mp-choices.server.ts": "p.house = 'commons'",
  // ControlAI's letter is signed by MPs in office and by Lords, in or out of it: a rule of that letter, in SQL.
  "lib/jobs/controlai-import.server.ts": "p.house = 'commons' … OR p.house = 'lords'",
};

const NAMES: readonly string[] = [...new Set([...HOUSES, ...BODIES])];

/**
 * The names that mean other things too: "other" is an answer to an ask and
 * who wrote a message, "parliament" where an address came from and a
 * briefing's tone. Comparing with one of these counts only when the other
 * side is named as a house or a body.
 */
const SHARED_WORDS: readonly string[] = ["other", "parliament"];

/** Something named as a house or a body. */
const NAMED = /house|bod(y|ies)/i;

/** A house compared with one written out, in SQL. */
const SQL_HOUSE = new RegExp(
  `\\bhouse\\s*(?:=|<>|!=|(?:NOT\\s+)?IN\\b)\\s*(?:ANY\\s*)?\\(?\\s*(?:ARRAY\\s*\\[\\s*)?'\\{?(?:${HOUSES.join("|")})\\b`,
  "i",
);

const COMPARING = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
]);

/** Words without one of which no code can compare a house or a body, so a file without any needn't be parsed. */
const MENTIONS = new RegExp(NAMES.join("|"));

/** Each place in `text`, a file's code, that compares a house or a body with its name, as `file:line  code`. */
function comparisons(file: string, text: string): string[] {
  if (!MENTIONS.test(text)) return [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  /** Whether `node` is a house's or a body's name written out, compared with `against`. */
  const naming = (node: ts.Node, against: ts.Node) =>
    ts.isStringLiteralLike(node) &&
    NAMES.includes(node.text) &&
    (!SHARED_WORDS.includes(node.text) || NAMED.test(against.getText(source)));
  const found: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isBinaryExpression(node) && COMPARING.has(node.operatorToken.kind)) {
      if (naming(node.left, node.right) || naming(node.right, node.left)) found.push(node);
    } else if (ts.isCaseClause(node) && naming(node.expression, node.parent.parent.expression)) found.push(node);
    else if ((ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) && SQL_HOUSE.test(node.text))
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
  "Don't compare a house or a body with its name. Read what the code needs from its entry in " +
  "lib/politician-houses.ts (houseDefinition(house).seat, .byPostcode, .peers, .addressForm, .sharedInbox, .body; " +
  "housesWhere() and housesOf() for a list of them), from its body's definition (BODY_DEFINITIONS in " +
  "lib/politicians/bodies.ts) or its import's steps (BODY_IMPORTS in lib/politicians/body-imports.server.ts), and " +
  "write a query's houses with houseIsSql() or as a parameter. If what it needs isn't there, add it to the " +
  "definition, for every house or body.";

describe("comparing a house or a body with its name", () => {
  // Parsing every file that names one takes over Vitest's five seconds on a loaded CI runner.
  it("happens nowhere but in the files listed, each of which still does", { timeout: 60_000 }, () => {
    const files = SITE.flatMap(siteFiles);
    expect(files.length).toBeGreaterThan(100);
    const found = files.flatMap((file) => comparisons(file, readFileSync(file, "utf8")));
    expect(
      found.filter((one) => !Object.hasOwn(ALLOWED, one.split(":")[0])),
      INSTEAD,
    ).toEqual([]);
    // A file that no longer compares one comes off the list.
    expect([...new Set(found.map((one) => one.split(":")[0]))].sort()).toEqual(Object.keys(ALLOWED).sort());
  });

  it("would spot each way of asking which house or body it is", () => {
    const code = [
      'if (politician.house === "commons") a();',
      'if ("lords" !== house) a();',
      'if (house != "senedd") a();',
      'if (member.house !== "other") a();',
      'if (body === "parliament") a();',
      'if (bodyOf(house) == "scottish-parliament") a();',
      'if (x === "ni-assembly") a();',
      'switch (house) { case "lords": a(); }',
      'switch (body) { case "parliament": a(); }',
      "query(\"SELECT 1 FROM politicians p WHERE p.house = 'commons'\");",
      "query(`SELECT 1 FROM politicians WHERE house <> 'other' AND id = ${id}`);",
      "query(\"SELECT 1 FROM politicians WHERE house IN ('commons', 'lords')\");",
      "query(\"SELECT 1 FROM politicians WHERE house = ANY (ARRAY['commons', 'lords'])\");",
      "query(\"SELECT 1 FROM politicians WHERE house = ANY('{commons,lords}')\");",
    ];
    expect(comparisons("a.ts", code.join("\n")).map((one) => one.split("  ")[0])).toEqual(
      code.map((_, i) => `a.ts:${i + 1}`),
    );
  });

  it("leaves alone what sets a house, reads its definition, or compares something else with a word they share", () => {
    const code = [
      'const member = { house: "commons" };',
      'if (houseDefinition(house).seat === "one-member") a();',
      'importBodyCounts("senedd", by);',
      "if (row.house === house) a();",
      'if (step.who === "other") a();',
      'if (row.source === "parliament") a();',
      'switch (tone) { case "parliament": a(); }',
      'if (m.House === "Commons") a();',
      'query("SELECT 1 FROM politicians p WHERE p.house = ANY($1::text[])", [houses]);',
      "query(\"INSERT INTO politician_addresses (address, source) VALUES ($1, 'parliament')\");",
      'query(`SELECT 1 FROM politicians p WHERE ${houseIsSql("p.house", houses)}`);',
    ];
    expect(comparisons("a.ts", code.join("\n"))).toEqual([]);
  });
});
