// The types, and the site's one check that needs them that no linter can
// run: a promise used where its value was meant (promiseAsValue). Both use
// one TypeScript program, which is most of what either costs.
import { pathToFileURL } from "node:url";
import ts from "typescript";

/** TypeScript's flags for null, undefined and void. */
const NULLISH = ts.TypeFlags.Null | ts.TypeFlags.Undefined | ts.TypeFlags.Void;

/**
 * Whether `type` is a promise, or another thing with a `then`, whenever it's
 * there: every part of a union of it that isn't null or undefined is one. A
 * union that may be one, such as React's ReactNode, isn't.
 */
function thenable(type) {
  const parts = (type.isUnion() ? type.types : [type]).filter((part) => !(part.flags & NULLISH));
  return parts.length > 0 && parts.every((part) => Boolean(part.getProperty("then")));
}

export const PROMISE_AS_VALUE = {
  boolean: "This is a promise, so Boolean() of it is always true. Await it first.",
  nullish: "This is a promise, which is never null or undefined, so ?? never takes the right side. Await it first.",
};

/**
 * A promise used where its value was meant: `Boolean(promise)` is always
 * true, and `promise ?? fallback` never falls back. Each passes the types, and
 * no-misused-promises, which looks at conditions, not at these. It comes of a
 * function that became async after its callers were written.
 *
 * @param {ts.Program} program
 * @param {ts.SourceFile} file
 * @returns {{ node: ts.Node, kind: keyof typeof PROMISE_AS_VALUE }[]}
 */
export function promiseAsValue(program, file) {
  const checker = program.getTypeChecker();
  const found = [];
  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "Boolean" &&
      node.arguments.length === 1 &&
      thenable(checker.getTypeAtLocation(node.arguments[0]))
    )
      found.push({ node, kind: "boolean" });
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken &&
      thenable(checker.getTypeAtLocation(node.left))
    )
      found.push({ node, kind: "nullish" });
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** Checks the project in `tsconfig`; returns whether it passed. */
export function typecheck(tsconfig = "tsconfig.json") {
  const config = ts.getParsedCommandLineOfConfigFile(
    tsconfig,
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  );
  const builder = ts.createIncrementalProgram({ rootNames: config.fileNames, options: config.options });
  const program = builder.getProgram();
  const diagnostics = [...ts.getPreEmitDiagnostics(program)];
  for (const file of program.getSourceFiles()) {
    if (
      file.isDeclarationFile ||
      program.isSourceFileFromExternalLibrary(file) ||
      file.fileName.includes("/node_modules/")
    )
      continue;
    for (const { node, kind } of promiseAsValue(program, file))
      diagnostics.push({
        file,
        start: node.getStart(file),
        length: node.getWidth(file),
        category: ts.DiagnosticCategory.Error,
        code: 0,
        messageText: `${PROMISE_AS_VALUE[kind]} (promise-as-value)`,
      });
  }
  builder.emit();
  const host = {
    getCanonicalFileName: (name) => name,
    getCurrentDirectory: ts.sys.getCurrentDirectory,
    getNewLine: () => "\n",
  };
  if (diagnostics.length) process.stderr.write(ts.formatDiagnosticsWithColorAndContext(diagnostics, host));
  return diagnostics.length === 0;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = typecheck() ? 0 : 1;
