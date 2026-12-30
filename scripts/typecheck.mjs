// The types, and the site's one check that needs them that no linter can
// run: a promise used where its value was meant (promiseAsValue). Both ask
// one TypeScript program, which is most of what either costs.
//
// SWITCH THIS TO SOMETHING STANDARD ONCE THERE IS ONE. promiseAsValue is a
// lint rule run by hand, through TypeScript's own API, which can change from
// one version to the next. It belongs in the linter as soon as either is so:
//   - Oxlint's JavaScript plugins are given types, so it can be a rule in
//     oxlint-plugin.mjs;
//   - Oxlint has a rule of its own that refuses both `Boolean(promise)` and
//     `promise ?? fallback`.
// Then delete this file, and have `npm run typecheck` run `tsc --noEmit`.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as ts from "typescript/ast";
import {
  API,
  DiagnosticCategory,
  formatDiagnostics,
  formatDiagnosticsWithColorAndContext,
  TypeFlags,
} from "typescript/sync";

/** TypeScript's flags for null, undefined and void. */
const NULLISH = TypeFlags.Null | TypeFlags.Undefined | TypeFlags.Void;

export const PROMISE_AS_VALUE = {
  boolean: "This is a promise, so Boolean() of it is always true. Await it first.",
  nullish: "This is a promise, which is never null or undefined, so ?? never takes the right side. Await it first.",
};

/** Each `Boolean(value)` and `value ?? fallback` in `file`, with its value. */
function valuesTested(file) {
  const found = [];
  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "Boolean" &&
      node.arguments.length === 1
    )
      found.push({ file, node, kind: "boolean", value: node.arguments[0] });
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
      found.push({ file, node, kind: "nullish", value: node.left });
    node.forEachChild(visit);
  };
  visit(file);
  return found;
}

/**
 * Whether each of `types` is a promise, or another thing with a `then`,
 * whenever it's there: every part of a union of it that isn't null or
 * undefined is one. A union that may be one, such as React's ReactNode, isn't.
 */
function thenable(api, checker, types) {
  const partsOf = types.map((type) =>
    (type.isUnionType() ? type.getTypes() : [type]).filter((part) => !(part.flags & NULLISH)),
  );
  const parts = [...new Map(partsOf.flat().map((part) => [part.id, part])).values()];
  const thens = api.batch(...parts.map((part) => checker.getPropertyOfType.gen(part, "then")));
  const withThen = new Set(parts.filter((_, i) => thens[i]).map((part) => part.id));
  return partsOf.map((own) => own.length > 0 && own.every((part) => withThen.has(part.id)));
}

/**
 * A promise used where its value was meant: `Boolean(promise)` is always
 * true, and `promise ?? fallback` never falls back. Each passes the types, and
 * no-misused-promises, which looks at conditions, not at these. It comes of a
 * function that became async after its callers were written.
 *
 * The compiler is a process of its own, so every file's types are asked for
 * together: a question for each would be far slower.
 *
 * @param {API} api
 * @param {import("typescript/sync").Project} project
 * @returns {{ file: ts.SourceFile, node: ts.Node, kind: keyof typeof PROMISE_AS_VALUE }[]}
 */
export function promiseAsValue(api, { program, checker }) {
  const tested = program
    .getSourceFileNames()
    .filter((name) => !name.includes("/node_modules/"))
    .map((name) => program.getSourceFile(name))
    .filter((file) => file && !file.isDeclarationFile)
    .flatMap(valuesTested);
  if (!tested.length) return [];
  const promises = thenable(api, checker, checker.getTypeAtLocation(tested.map(({ value }) => value)));
  return tested.filter((_, i) => promises[i]).map(({ file, node, kind }) => ({ file, node, kind }));
}

/** A promise used as a value, as an error TypeScript can print with its own. */
function asDiagnostic({ file, node, kind }) {
  const [pos, end] = [node.getStart(file), node.getEnd()];
  const [startPosition, endPosition] = [pos, end].map((at) => file.getLineAndCharacterOfPosition(at));
  const lines = file.text.split("\n").map((text, line) => ({ line, text }));
  return {
    fileName: file.fileName,
    pos,
    end,
    startPosition,
    endPosition,
    sourceLines: lines.slice(startPosition.line, endPosition.line + 1),
    category: DiagnosticCategory.Error,
    code: 0,
    text: `${PROMISE_AS_VALUE[kind]} (promise-as-value)`,
  };
}

/**
 * The errors in the project in `tsconfig`, as text, or "" if there are none.
 * In `colour`, each has its line of code. Without, each is on a line that
 * starts `file(line,column): error`, which staleTypesHint in
 * scripts/gate.mjs reads.
 */
export function typeErrors(tsconfig = "tsconfig.json", colour = false) {
  const path = resolve(tsconfig);
  const api = new API();
  try {
    const project = api.createSnapshot({ openProjects: [path] }).getConfiguredProject(path);
    const { program } = project;
    const diagnostics = [
      ...program.getConfigFileParsingDiagnostics(),
      ...program.getProgramDiagnostics(),
      ...program.getSyntacticDiagnostics(),
      ...program.getGlobalDiagnostics(),
      ...program.getSemanticDiagnostics(),
      ...promiseAsValue(api, project).map(asDiagnostic),
    ];
    return (colour ? formatDiagnosticsWithColorAndContext : formatDiagnostics)(diagnostics, program);
  } finally {
    api.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = typeErrors("tsconfig.json", process.stderr.isTTY);
  process.stderr.write(errors);
  process.exitCode = errors ? 1 : 0;
}
