#!/usr/bin/env node
// Tries lint rules before they're adopted: how many lines each would flag,
// in the site's code and in its tests, then each line. A rule that flags two
// lines is fixed in passing; one that flags forty is left out, or needs a
// list of files still to change.
//
//   npm run lint:try -- <rule> [<rule>…] [-- <file or glob>…]
//   npm run lint:try -- typescript/strict-boolean-expressions
//   npm run lint:try -- 'no-console={"allow":["warn"]}' -- lib app
//
// A rule is named as oxlint names it (`oxlint --rules` lists them), or as
// ESLint does (`@typescript-eslint/…`, `react-hooks/…`). Its options follow an
// `=`, as JSON: an object is the rule's one option, an array its options in
// order. Each rule is added, for this run only, to every .ts and .tsx file
// but the backup's, beside the rules in oxlint.config.mts, with the types, so
// a rule that needs them works. With no files named, it lints the whole repo.
import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * The rules asked for, by name, each with its setting, and the files to lint.
 *
 * @param {string[]} args
 * @returns {{ rules: Record<string, unknown>, files: string[] }}
 */
export function parseTry(args) {
  const split = args.indexOf("--");
  const named = split === -1 ? args : args.slice(0, split);
  const files = split === -1 ? ["."] : args.slice(split + 1);
  if (named.length === 0) throw new Error("Name a rule or more: npm run lint:try -- <rule> [-- <files>]");
  const rules = Object.fromEntries(
    named.map((arg) => {
      const at = arg.indexOf("=");
      if (at === -1) return [oxlintName(arg), "error"];
      const options = JSON.parse(arg.slice(at + 1));
      return [oxlintName(arg.slice(0, at)), ["error", ...(Array.isArray(options) ? options : [options])]];
    }),
  );
  return { rules, files: files.length > 0 ? files : ["."] };
}

/** ESLint's name for a rule as Oxlint has it: its plugin, a slash, its name. */
export function oxlintName(rule) {
  const plugins = { "@typescript-eslint": "typescript", "react-hooks": "react", "@next/next": "nextjs" };
  const slash = rule.lastIndexOf("/");
  if (slash === -1) return `eslint/${rule}`;
  const plugin = rule.slice(0, slash);
  return `${plugins[plugin] ?? plugin}/${rule.slice(slash + 1)}`;
}

/** Whether a file is a test's, or the tests' own code, rather than the site's. */
export const isTest = (file) => /\.test\.tsx?$/.test(file) || file.startsWith("tests/");

/**
 * What the rules flagged in `diagnostics` (Oxlint's, as JSON), by rule: how
 * many lines in site code and in tests, and each line as "file:line message".
 *
 * @param {{ filename: string, code: string, message: string, labels: { span: { line: number } }[] }[]} diagnostics
 * @param {string[]} rules
 */
export function tally(diagnostics, rules) {
  return rules.map((rule) => {
    const [plugin, name] = rule.split("/");
    // Oxlint's findings name Next's plugin `next`.
    const code = `${plugin === "nextjs" ? "next" : plugin}(${name})`;
    const lines = diagnostics
      .filter((diagnostic) => diagnostic.code === code)
      .map((diagnostic) => ({
        file: diagnostic.filename,
        line: diagnostic.labels[0].span.line,
        message: diagnostic.message,
      }));
    return {
      rule,
      site: lines.filter((line) => !isTest(line.file)).length,
      tests: lines.filter((line) => isTest(line.file)).length,
      lines: lines.map(({ file, line, message }) => `${file}:${line} ${message}`),
    };
  });
}

/** The report of `tally`, as it's printed. */
export function report(tallies) {
  return tallies
    .map(({ rule, site, tests, lines }) =>
      [`${rule}: ${site} in site code, ${tests} in tests`, ...lines.map((line) => `  ${line}`)].join("\n"),
    )
    .join("\n\n");
}

/** The config for a try: oxlint.config.mts, with `rules` on every .ts and .tsx file but the backup's. */
export function tryConfig(rules) {
  const plugins = [...new Set(Object.keys(rules).map((rule) => rule.split("/")[0]))];
  return `import config from "./oxlint.config.mts";
export default {
  ...config,
  plugins: [...new Set([...(config.plugins ?? []), ...${JSON.stringify(plugins)}])],
  overrides: [
    ...(config.overrides ?? []),
    { files: ["**/*.{ts,tsx}"], excludeFiles: ["backup/**"], rules: ${JSON.stringify(rules)} },
  ],
};
`;
}

/** Beside oxlint.config.mts, as Oxlint reads a config's globs from its own folder. */
const TRY_CONFIG = "oxlint.try.config.mts";

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { rules, files } = parseTry(process.argv.slice(2));
  writeFileSync(TRY_CONFIG, tryConfig(rules));
  try {
    console.error(`Linting ${files.join(" ")} with ${Object.keys(rules).join(", ")}…`);
    const run = spawnSync("npx", ["oxlint", "-c", TRY_CONFIG, "--type-aware", "--format", "json", ...files], {
      encoding: "utf8",
      maxBuffer: 1e9,
    });
    if (run.status !== 0 && run.status !== 1) throw new Error(`oxlint failed: ${run.stderr}${run.stdout}`);
    console.log(report(tally(JSON.parse(run.stdout).diagnostics, Object.keys(rules))));
  } finally {
    rmSync(TRY_CONFIG);
  }
}
