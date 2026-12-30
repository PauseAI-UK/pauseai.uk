// A file of code as its syntax tree, for the checks and scripts that read
// code without needing its types. TypeScript's compiler parses it, in a
// process of its own that starts with the first file and ends with ours.
// `typescript/ast` has what a tree is read with, such as isCallExpression.
import { relative } from "node:path";
import { isSwitchStatement, SyntaxKind } from "typescript/ast";
import { API } from "typescript/sync";

/** @type {API | undefined} */
let api;

/**
 * `text` parsed as the language `file`'s ending says, such as JSX in a .tsx.
 * The file needn't exist.
 *
 * @param {string} file its path, from the repo's root, where everything here is run, unless it's absolute
 * @param {string} text
 */
export function parse(file, text) {
  api ??= new API();
  const parsed = api.createSourceFile(file, text);
  // The compiler can forget the file, as the whole tree is here.
  parsed.dispose();
  return parsed.sourceFile;
}

/**
 * A parsed file's path from the repo's root, as its own `fileName` is absolute.
 *
 * @param {import("typescript/ast").SourceFile} source
 */
export function repoPath(source) {
  return relative(process.cwd(), source.fileName);
}

/**
 * Whether an import's clause, if it has one, is `import type`.
 *
 * @param {import("typescript/ast").ImportClause | undefined} clause
 */
export function isTypeImport(clause) {
  return clause?.phaseModifier === SyntaxKind.TypeKeyword;
}

/**
 * What the `switch` that a `case` is in switches on.
 *
 * @param {import("typescript/ast").CaseClause} clause
 */
export function switchedOn(clause) {
  const statement = clause.parent.parent;
  if (!isSwitchStatement(statement)) throw new Error("A case outside a switch");
  return statement.expression;
}
