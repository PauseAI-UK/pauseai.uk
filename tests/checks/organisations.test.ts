import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { SKIP_DIRS } from "@/scripts/skip-dirs.mjs";
import { ORGANISATIONS } from "@/lib/organisations";
import { queryAsOwner } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";

// No code asks which organisation it's running for (plans/organisations.md,
// "The list of organisations"): it asks whether the organisation has a
// part, or reads one of its settings, so a new organisation needs only its
// entry in lib/organisations.ts. This fails on the site's code anywhere else
// that compares an organisation, its id or its name: with one of the
// organisations that file names, with an organisation's name written out,
// an organisation's id or name with a value written out, or org_id with a
// number in SQL. The organisations table holds exactly the list's ids.

/** The site's code: everything the server or a browser runs. */
const SITE = ["app", "components", "lib", "netlify"];

/** The organisations lib/organisations.ts names, which only it may compare with. */
const NAMED = /\b(PAUSEAI_UK_ORGANISATION|ALLIANCE_ORGANISATION|DEFAULT_ORGANISATION)\b/;

/** An organisation's id or name, read off something named as one. */
const ID_OR_NAME = /(organi[sz]ation|\borg)\w*\??\.(id|name)$/i;

/** org_id compared with a number, in SQL. */
const SQL_ORG = /\borg_id\s*(=|<>|!=)\s*\d/;

const COMPARING = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
]);

/** Words without one of which no code can compare an organisation, so a file without any needn't be parsed. */
const MENTIONS = new RegExp(
  [
    /organi[sz]ation|\borg/i.source,
    ...ORGANISATIONS.map(({ name }) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
  ].join("|"),
  "i",
);

/** Each place in `text`, a file's code, that compares an organisation, as `file:line  code`. */
function comparisons(file: string, text: string): string[] {
  if (!MENTIONS.test(text)) return [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const names = new Set(ORGANISATIONS.map(({ name }) => name));
  const written = (node: ts.Node) =>
    ts.isNumericLiteral(node) || ts.isStringLiteralLike(node) || ts.isTemplateExpression(node);
  const naming = (node: ts.Node) =>
    NAMED.test(node.getText(source)) || (ts.isStringLiteralLike(node) && names.has(node.text));
  const found: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isBinaryExpression(node) && COMPARING.has(node.operatorToken.kind)) {
      const sides = [node.left, node.right];
      const idOrName = sides.some((side) => ID_OR_NAME.test(side.getText(source)));
      if (sides.some(naming) || (idOrName && sides.some(written))) found.push(node);
    } else if (ts.isCaseClause(node) && naming(node.expression)) found.push(node);
    else if ((ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) && SQL_ORG.test(node.text))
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

describe("comparing organisations", () => {
  // Parsing every file that mentions an organisation takes over Vitest's five seconds on a loaded CI runner.
  it("happens only in lib/organisations.ts", { timeout: 60_000 }, () => {
    const files = SITE.flatMap(siteFiles).filter((file) => file !== "lib/organisations.ts");
    expect(files.length).toBeGreaterThan(100);
    expect(files.flatMap((file) => comparisons(file, readFileSync(file, "utf8")))).toEqual([]);
  });

  it("would spot each way of asking which organisation it is", () => {
    const code = [
      "if (organisation === ALLIANCE_ORGANISATION) a();",
      "if (current.id !== PAUSEAI_UK_ORGANISATION.id) a();",
      "if (organisation.id === 2) a();",
      'if (org.name == "Safe AI Alliance US") a();',
      'if (name === "PauseAI UK") a();',
      "switch (organisation) { case DEFAULT_ORGANISATION: a(); }",
      'query("SELECT 1 FROM supporters WHERE org_id = 1");',
      "query(`SELECT 1 FROM supporters WHERE org_id <> 2 AND id = ${id}`);",
    ];
    expect(comparisons("a.ts", code.join("\n")).map((one) => one.split("  ")[0])).toEqual(
      code.map((_, i) => `a.ts:${i + 1}`),
    );
  });

  it("leaves alone what asks of its parts and settings, or looks one up by a value it was given", () => {
    const code = [
      'if (hasPart(organisation, "supporters/people")) a();',
      "const found = ORGANISATIONS.find(({ id }) => id === org);",
      "if (person.name === 'Jane') a();",
      'query("SELECT 1 FROM supporters WHERE org_id = $1", [id]);',
      "return ALLIANCE_ORGANISATION;",
    ];
    expect(comparisons("a.ts", code.join("\n"))).toEqual([]);
  });
});

// The organisation any address works as is never stood in for one nobody
// named: work that isn't told whose it is asks currentOrganisation(), which
// throws. So DEFAULT_ORGANISATION is named only where an address that's no
// organisation's is what's being decided, each file here with why.
const NAMES_DEFAULT: Record<string, string> = {
  "lib/organisations.ts": "defines it, and where each organisation's pages and the API are on a build",
  "lib/site-hosts.ts": "an address that's no organisation's, such as a deploy preview's, works as it",
  "lib/oversight/errors-seen.server.ts":
    "an error that's no organisation's is written in its transaction, with no org_id",
  "components/layout/Organisation.tsx":
    "a component drawn outside any organisation's pages, as an example in the gallery is",
};

/** An example for the component gallery, which is drawn as whichever organisation it shows. */
const EXAMPLE = /\.(examples|gallery)(\.client)?\.tsx?$|\/gallery\//;

describe("standing in the default organisation", () => {
  it("happens only where an address that's no organisation's is decided", () => {
    const naming = SITE.flatMap(siteFiles).filter(
      (file) => !EXAMPLE.test(file) && /\bDEFAULT_ORGANISATION\b/.test(readFileSync(file, "utf8")),
    );
    expect(naming.sort()).toEqual(Object.keys(NAMES_DEFAULT).sort());
  });
});

describeWithDatabase("the organisations table", () => {
  useTestDatabase();

  it("holds exactly the ids in lib/organisations.ts", async () => {
    expect(await queryAsOwner("SELECT id FROM organisations ORDER BY id")).toEqual(
      ORGANISATIONS.map(({ id }) => ({ id })).sort((a, b) => a.id - b.id),
    );
  });
});
