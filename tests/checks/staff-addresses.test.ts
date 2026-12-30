import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as ts from "typescript/ast";
import { describe, expect, it } from "vitest";
import { STAFF_SECTIONS } from "@/lib/staff-sections";
import { parse } from "../../scripts/parse.mjs";

// A staff page's address is written once, by its helper in
// lib/staff-links.ts, so moving a page changes its line there. This fails
// on one written out in a string anywhere else, tests among them: alone,
// after the site's own address, or in SQL. A comment, a test's title and a
// regular expression may say one, and so may a route named by its folders,
// such as /staff/supporters/people/[id].
const ROOT = join(__dirname, "..", "..");

/** The files whose subject is the addresses themselves, each with why it writes them. */
const WRITES_THEM: Record<string, string> = {
  "lib/staff-links.ts": "the helpers themselves, for Your account, which is outside the tree",
  "lib/staff-links.test.ts": "the helpers' own test",
  "lib/staff-sections.test.ts": "the tree's own test",
  "tests/routes.ts": "the storyboard's list of every route, by its folders",
};

/** A staff page's address at the start of a string, after an address of the site's, or in SQL's quotes. */
const ADDRESS = new RegExp(
  `(^|^https?://[\\w.:-]+|')/staff/(me|(${STAFF_SECTIONS.join("|")})/[a-z-]+)(?![\\w-])(?!.*\\[)`,
);

/** The staff addresses written out in `text`'s strings. */
function writtenIn(file: string, text: string): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) return;
    const said =
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node);
    if (said && node.text.split("\n").some((line) => ADDRESS.test(line))) found.push(node.text.slice(0, 80));
    node.forEachChild(visit);
  };
  visit(parse(file, text));
  return found;
}

describe("staff pages' addresses", () => {
  it("are taken from their helpers everywhere", () => {
    const files = globSync(["*.ts", "{app,components,lib,netlify/functions,tests}/**/*.{ts,tsx}"], {
      cwd: ROOT,
      exclude: (path) => path.split("/").includes("node_modules"),
    });
    expect(files.length).toBeGreaterThan(1000);
    const found = files
      .filter((file) => !(file in WRITES_THEM) && !file.startsWith("tests/checks/"))
      .flatMap((file) => {
        const text = readFileSync(join(ROOT, file), "utf8");
        return text.includes("/staff/") ? writtenIn(file, text).map((address) => `${file}: ${address}`) : [];
      });
    expect(found, "Take a staff page's address from staffHref (lib/staff-links.ts).").toEqual([]);
  });

  it("are found alone, after the site's address, before an ID and in SQL, but not as a route or in words", () => {
    const count = (code: string) => writtenIn("a.ts", code).length;
    expect(count('go("/staff/supporters/people?q=jo")')).toBe(1);
    expect(count('go("https://pauseai.uk/staff/me")')).toBe(1);
    expect(count("go(`/staff/politicians/people/${id}`)")).toBe(1);
    expect(count("go(`${BASE}/staff/politicians/people`)")).toBe(1);
    expect(count("sql(`SELECT id,\n '/staff/politicians/people/' || id`)")).toBe(1);
    expect(count('at("/staff/supporters/people/[id]")')).toBe(0);
    expect(count('it("GET /staff/supporters/people/download")')).toBe(0);
    expect(count('go("/staff/login")')).toBe(0);
  });
});
