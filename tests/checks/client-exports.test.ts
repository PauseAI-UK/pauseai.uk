import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as ts from "typescript/ast";
import { describe, expect, it } from "vitest";
import { resolveImport } from "@/scripts/storyboard-reach.mjs";
import { siteSources } from "./server-code";
import { isTypeImport, parse, repoPath } from "../../scripts/parse.mjs";

// A file without "use client" takes only components and hooks from a
// "use client" file, never data or a plain function. Next hands the server
// a reference to a client module rather than its values, so a constant read
// there is undefined, and the types don't know: nothing fails until a build
// renders the page. Data both sides need goes in a file of its own, such as
// a gallery example's Component.examples.ts.
const ROOT = join(__dirname, "..", "..");

const isClient = (text: string) => /^\s*["']use client["']/.test(text);

/** A component's name or a hook's, which a server file can take from a client one. */
const isComponentOrHook = (name: string) => /^[A-Z].*[a-z]|^use[A-Z]/.test(name);

/**
 * What `source` takes from a client file that isn't a component or a hook,
 * as "file: name from client file". `clientFile` gives the client file an
 * import names, or undefined for any other.
 */
function clientValuesTaken(source: ts.SourceFile, clientFile: (spec: string) => string | undefined): string[] {
  if (isClient(source.text)) return [];
  return source.statements.flatMap((statement) => {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) return [];
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || isTypeImport(statement.importClause)) return [];
    const from = clientFile(statement.moduleSpecifier.text);
    if (!from) return [];
    const names = ts.isNamespaceImport(bindings)
      ? [`* as ${bindings.name.text}`]
      : bindings.elements
          .filter((element) => !element.isTypeOnly)
          .map((element) => (element.propertyName ?? element.name).text)
          .filter((name) => !isComponentOrHook(name));
    return names.map((name) => `${repoPath(source)}: ${name} from ${from}`);
  });
}

/** Whether each file of the repo read so far is a client file. */
const clientFiles = new Map<string, boolean>();

/** The client file that `spec`, imported by `importer`, names in the repo. */
function repoClientFile(importer: string, spec: string): string | undefined {
  const file = resolveImport(ROOT, importer, spec);
  if (!file || !/\.tsx?$/.test(file)) return undefined;
  if (!clientFiles.has(file)) clientFiles.set(file, isClient(readFileSync(join(ROOT, file), "utf8")));
  return clientFiles.get(file) ? file : undefined;
}

describe("what server files take from client files", { timeout: 60_000 }, () => {
  it("is only components and hooks", () => {
    const taken = siteSources().flatMap((source) =>
      clientValuesTaken(source, (spec) => repoClientFile(repoPath(source), spec)),
    );
    expect(taken).toEqual([]);
  });

  it("finds data, a plain function or a whole module taken, and nothing else", () => {
    const lines = [
      'import Widget, { EXAMPLES, helper as h, Thing, useThing, type Kind } from "./Widget";',
      'import * as everything from "./Widget";',
      'import type { Other } from "./Widget";',
      'import Only from "./Widget";',
      'import "./Widget";',
      'import { NOT_CLIENT } from "./plain";',
      "export const x = 1;",
    ];
    const widget = (spec: string) => (spec === "./Widget" ? "app/Widget.tsx" : undefined);
    expect(clientValuesTaken(parse("app/page.tsx", lines.join("\n")), widget)).toEqual([
      "app/page.tsx: EXAMPLES from app/Widget.tsx",
      "app/page.tsx: helper from app/Widget.tsx",
      "app/page.tsx: * as everything from app/Widget.tsx",
    ]);
  });

  it("lets a client file take anything", () => {
    const source = parse("app/Other.tsx", '"use client";\nimport { EXAMPLES } from "./Widget";');
    expect(clientValuesTaken(source, () => "app/Widget.tsx")).toEqual([]);
  });
});
