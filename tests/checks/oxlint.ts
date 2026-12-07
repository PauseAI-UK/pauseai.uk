import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { OxlintConfig } from "oxlint";

/** A rule's finding in a made-up file: its rule as `plugin/rule`, and the line it's on. */
export type Finding = { file: string; line: number; rule: string; message: string };

const OXLINT = resolve("node_modules/.bin/oxlint");
const PLUGIN = resolve("oxlint-plugin.mjs");

/**
 * What Oxlint finds in made-up files, at the paths given, linted with
 * `config` and the site's plugin (oxlint-plugin.mjs), without the types. They
 * go in a folder of their own outside the repo, as Oxlint leaves out what
 * the repo's .gitignore does, tmp/ among it.
 */
export function lintMadeUp(config: OxlintConfig, files: Record<string, string>): Finding[] {
  const root = mkdtempSync(join(tmpdir(), "oxlint-"));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    writeFileSync(join(root, ".oxlintrc.json"), JSON.stringify({ ...config, jsPlugins: [PLUGIN] }));
    const run = spawnSync(OXLINT, ["--format", "json", ...Object.keys(files)], { cwd: root, encoding: "utf8" });
    if (run.status !== 0 && run.status !== 1) throw new Error(`oxlint failed: ${run.stderr}${run.stdout}`);
    const { diagnostics } = JSON.parse(run.stdout) as {
      diagnostics: { filename: string; code: string; message: string; labels: { span: { line: number } }[] }[];
    };
    return diagnostics.map(({ filename, code, message, labels }) => ({
      file: filename,
      line: labels[0].span.line,
      rule: code.replace(/^(.*)\((.*)\)$/, "$1/$2"),
      message,
    }));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
