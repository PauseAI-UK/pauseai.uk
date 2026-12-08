import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";
import { staffPartAt } from "@/lib/staff-sections";

// Every staff page, route handler and Server Action under app/(staff)/ must
// call requireStaff() first. proxy.ts only checks that a cookie exists; this
// is what makes every staff entry point check the session in the database.
//
// Each exported function is its own entry point: a page's default export, a
// route's GET or POST, and every function in a "use server" file. So each is
// checked on its own, by parsing the code, and a mention in a comment
// doesn't count.
//
// Components (_components/) and the layout only render what a page hands
// them, so they're not entry points, but a "use server" file among them is. The login page and the three steps
// of logging in with Google are how staff get a session, so they can't
// require one.
const ROOT = "app/(staff)";
const OPEN = new Set([
  "staff/login/page.tsx",
  "staff/api/google/start/route.ts",
  "staff/api/google/callback/route.ts",
  "staff/api/google/handoff/route.ts",
  // A local build's printed login link, a 404 anywhere else.
  "staff/api/local-login/route.ts",
  // The dev login: a fixture build's one-click session, a 404 anywhere else.
  "staff/api/dev-login/route.ts",
]);

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/**
 * The pages and route handlers, outside private folders (_components/),
 * which Next never routes; and every "use server" file, wherever it is, as
 * a feature's Server Actions are in its folder of components.
 */
function entryPoints(root: string) {
  return files(root)
    .map((path) => ({ name: relative(root, path).split("\\").join("/"), source: readFileSync(path, "utf8") }))
    .filter(
      ({ name, source }) =>
        /^(?!(.*\/)?_)(.*\/)?(page|route)\.tsx?$/.test(name) || /^\s*["']use server["']/m.test(source),
    );
}

function isExported(node: ts.Node): boolean {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
}

// A call to requireStaff() in this code, but not inside a function defined
// there, which might never run.
function callsRequireStaff(node: ts.Node): boolean {
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "requireStaff") {
    return true;
  }
  if (ts.isFunctionLike(node)) return false;
  return ts.forEachChild(node, callsRequireStaff) ?? false;
}

/** What's wrong with one entry point file: each exported function that doesn't call requireStaff() first. */
function problems(name: string, source: string): string[] {
  const kind = name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, kind);
  const found: string[] = [];

  function check(fn: string, body: ts.Node | undefined) {
    const first = body && ts.isBlock(body) ? body.statements[0] : body;
    if (!first || !callsRequireStaff(first)) found.push(`${name}: ${fn} doesn't call requireStaff() first`);
  }

  for (const statement of file.statements) {
    if (ts.isFunctionDeclaration(statement) && isExported(statement)) {
      check(statement.name?.text ?? "default export", statement.body);
    } else if (ts.isVariableStatement(statement) && isExported(statement)) {
      for (const { name: variable, initializer } of statement.declarationList.declarations) {
        if (initializer && (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer))) {
          check(variable.getText(), initializer.body);
        } else if (initializer && ts.isCallExpression(initializer)) {
          // A wrapped handler, which this can't see inside.
          found.push(`${name}: can't check ${variable.getText()}; write it as a function here`);
        }
      }
    } else if (ts.isExportAssignment(statement) || ts.isExportDeclaration(statement)) {
      if (!statement.getText().startsWith("export type")) {
        found.push(`${name}: can't check \`${statement.getText()}\`; export a function declared here`);
      }
    }
  }
  return found;
}

/** The two staff pages outside the tree, which name themselves. */
const OUTSIDE_THE_TREE: Record<string, string> = { "/staff": "dashboard", "/staff/me": "me" };

/** The string a requireStaff() call in this code names as its place, or the code it's given otherwise. */
function requirement(node: ts.Node): string | undefined {
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "requireStaff") {
    const [arg] = node.arguments;
    return arg && ts.isStringLiteral(arg) ? arg.text : arg?.getText();
  }
  return ts.forEachChild(node, requirement);
}

/**
 * What's wrong with one page's or download's place: an exported function
 * naming, as requireStaff()'s place, something other than the part of
 * lib/staff-sections.ts its folder is in. The dashboard and Your account
 * name themselves.
 */
function placeProblems(name: string, source: string): string[] {
  // Its URL: the folders it's in, but route groups, such as (signed-in).
  const path = `/${name.replace(/\([^/]+\)\//g, "").replace(/\/?(page\.tsx|route\.ts)$/, "")}`;
  const wanted = staffPartAt(path)?.id ?? OUTSIDE_THE_TREE[path];
  if (!wanted) return [`${name}: ${path} isn't in any part of lib/staff-sections.ts`];
  const kind = name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, kind);
  return file.statements.flatMap((statement) => {
    if (!ts.isFunctionDeclaration(statement) || !isExported(statement) || !statement.body) return [];
    const fn = statement.name?.text ?? "default export";
    const asked = requirement(statement.body.statements[0]);
    return asked === wanted ? [] : [`${name}: ${fn} names ${asked}, but it's in ${wanted}`];
  });
}

/** Every staff page's and download's place problems: the pages and route handlers, but the login's and the API's. */
function misplaced(root: string): string[] {
  return entryPoints(root)
    .filter(
      ({ name }) => !OPEN.has(name) && !name.startsWith("staff/api/") && /(^|\/)(page\.tsx|route\.ts)$/.test(name),
    )
    .flatMap(({ name, source }) => placeProblems(name, source));
}

function unprotected(root: string): string[] {
  return entryPoints(root)
    .filter(({ name }) => !OPEN.has(name))
    .flatMap(({ name, source }) => problems(name, source));
}

describe("staff auth", () => {
  it("every staff page, route and Server Action calls requireStaff() first", () => {
    expect(unprotected(ROOT)).toEqual([]);
    expect(entryPoints(ROOT).length).toBeGreaterThan(OPEN.size);
  });

  it("every staff page and download names the part its folder is in", () => {
    expect(misplaced(ROOT)).toEqual([]);
  });

  describe("on a made-up staff interface", () => {
    let dir: string;

    function tree(sources: Record<string, string>) {
      dir = mkdtempSync(join(tmpdir(), "staff-auth-"));
      for (const [path, source] of Object.entries(sources)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), source);
      }
      return dir;
    }

    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    it("passes pages, routes and Server Actions that call it first, and skips the rest", () => {
      const root = tree({
        "staff/page.tsx": [
          "export const metadata = { title: 'Staff' };",
          "export type Search = { q?: string };",
          "export default async function Page() { const { email } = await requireStaff(); return email; }",
        ].join("\n"),
        "staff/api/thing/route.ts": [
          "export const dynamic = 'force-dynamic';",
          "export async function GET() { await requireStaff(); }",
          "export const POST = async () => requireStaff();",
          "export const PUT = async function () { await requireStaff(); };",
        ].join("\n"),
        "staff/actions.ts": [
          '"use server";',
          "export async function one() { await requireStaff(); }",
          "export async function two() { const { email } = await requireStaff(); return email; }",
          "async function helper() {}",
        ].join("\n"),
        "staff/login/page.tsx": "export default function Login() {}",
        "staff/api/google/start/route.ts": "export async function GET() {}",
        "staff/api/google/callback/route.ts": "export async function GET() {}",
        "staff/api/google/handoff/route.ts": "export async function GET() {}",
        "staff/_components/Table.tsx": "export function Table() {}",
        "staff/_components/page.tsx": "export default function NotAPage() {}",
        "staff/_components/events/actions.ts": '"use server";\nexport async function save() { await requireStaff(); }',
        "staff/page.test.tsx": "export function test() {}",
        "layout.tsx": "export default function Layout() {}",
      });
      expect(unprotected(root)).toEqual([]);
      expect(entryPoints(root)).toHaveLength(8);
    });

    it("finds each exported function that doesn't", () => {
      const root = tree({
        // Only a comment mentions it.
        "staff/x/page.tsx": "// Calls requireStaff() first.\nexport default async function Page() {}",
        "staff/api/y/route.ts": [
          "export async function GET() { await requireStaff(); }",
          // Not first: work happens before the session is checked.
          "export async function POST() { await work(); await requireStaff(); }",
          // Only inside a function that might never run.
          "export async function PUT() { const later = () => requireStaff(); }",
          "export const DELETE = async () => {};",
          "export const PATCH = wrap(handler);",
        ].join("\n"),
        // One of two actions forgets.
        "staff/more.ts":
          "'use server'\nexport async function ok() { await requireStaff(); }\nexport async function f() {}",
        // A feature's actions, beside its forms.
        "staff/_components/events/actions.ts": "'use server'\nexport async function save() {}",
        "staff/z/page.tsx": "async function Page() {}\nexport default Page;",
        "staff/w/page.tsx": "async function Page() {}\nexport { Page as default };",
        "staff/v/page.tsx": "export default async function () {}",
        "staff/u/page.tsx": "export declare function Page(): void;",
      });
      expect(unprotected(root).sort()).toEqual([
        "staff/_components/events/actions.ts: save doesn't call requireStaff() first",
        "staff/api/y/route.ts: DELETE doesn't call requireStaff() first",
        "staff/api/y/route.ts: POST doesn't call requireStaff() first",
        "staff/api/y/route.ts: PUT doesn't call requireStaff() first",
        "staff/api/y/route.ts: can't check PATCH; write it as a function here",
        "staff/more.ts: f doesn't call requireStaff() first",
        "staff/u/page.tsx: Page doesn't call requireStaff() first",
        "staff/v/page.tsx: default export doesn't call requireStaff() first",
        "staff/w/page.tsx: can't check `export { Page as default };`; export a function declared here",
        "staff/x/page.tsx: Page doesn't call requireStaff() first",
        "staff/z/page.tsx: can't check `export default Page;`; export a function declared here",
      ]);
    });
    it("finds each page or download naming a place other than its folder's part, or in no part", () => {
      const root = tree({
        "staff/page.tsx": 'export default async function Home() { await requireStaff("dashboard"); }',
        "staff/me/page.tsx": 'export default async function Me() { await requireStaff("dashboard"); }',
        "staff/politicians/people/[id]/page.tsx": [
          'export async function generateMetadata() { await requireStaff("politicians/people"); }',
          'export default async function Page() { await requireStaff("politicians/people"); }',
        ].join("\n"),
        "staff/supporters/people/[id]/page.tsx": [
          'export async function generateMetadata() { await requireStaff("dashboard"); }',
          'export default async function Page() { await requireStaff("supporters/people"); }',
        ].join("\n"),
        "staff/admin/accounts/page.tsx": "export default async function Page() { await requireStaff(PLACE); }",
        "staff/supporters/campaigns/download/route.ts":
          'export async function GET() { await requireStaff("supporters/people"); }',
        "staff/elsewhere/page.tsx": 'export default async function Page() { await requireStaff("dashboard"); }',
        "staff/api/thing/route.ts": 'export async function GET() { await requireStaff("me"); }',
        "staff/login/page.tsx": "export default function Login() {}",
      });
      expect(misplaced(root).sort()).toEqual([
        "staff/admin/accounts/page.tsx: Page names PLACE, but it's in admin/accounts",
        "staff/elsewhere/page.tsx: /staff/elsewhere isn't in any part of lib/staff-sections.ts",
        "staff/me/page.tsx: Me names dashboard, but it's in me",
        "staff/supporters/campaigns/download/route.ts: GET names supporters/people, but it's in supporters/campaigns",
        "staff/supporters/people/[id]/page.tsx: generateMetadata names dashboard, but it's in supporters/people",
      ]);
    });
  });
});
