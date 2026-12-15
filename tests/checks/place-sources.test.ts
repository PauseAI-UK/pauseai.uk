import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { SKIP_DIRS } from "@/scripts/skip-dirs.mjs";
import { ORGANISATIONS, placeSourceOf } from "@/lib/organisations";

// No code asks which place source an organisation's country has
// (PLACE_SOURCES in lib/organisations.ts; docs/code-structure.md, "Kinds of
// a thing"): it asks what it needs of the source, its facts through
// lib/organisations.ts and what it does through
// lib/supporters/places.server.ts, so a new source is an entry and a class.
// This fails on the site's code anywhere else that names a source, or asks
// an organisation for its source.

/** The site's code: everything the server or a browser runs. */
const SITE = ["app", "components", "lib", "netlify"];

/** The modules of the place sources: their facts, and a class of each. */
const MODULES = ["lib/organisations.ts", "lib/supporters/places.server.ts"];

/** A source named in quotes, or placeSourceOf() asked. */
const NAMING = new RegExp(
  [...new Set(ORGANISATIONS.map(placeSourceOf))].map((name) => `["'\`]${name}["'\`]`).join("|") +
    "|\\bplaceSourceOf\\(",
);

/** Each line of `text`, a file's code, that names a source, as `file:line  code`. */
function namings(file: string, text: string): string[] {
  return text.split("\n").flatMap((line, i) => (NAMING.test(line) ? [`${file}:${i + 1}  ${line.trim()}`] : []));
}

/** Every file of the site's code but its tests, by its path from the repo's root. */
function siteFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : siteFiles(path);
    return /\.(tsx?|mjs)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [relative(process.cwd(), path)] : [];
  });
}

describe("naming a place source", () => {
  it("happens only in its modules", () => {
    const files = SITE.flatMap(siteFiles).filter((file) => !MODULES.includes(file));
    expect(files.length).toBeGreaterThan(100);
    expect(files.flatMap((file) => namings(file, readFileSync(file, "utf8")))).toEqual([]);
  });

  it("would spot a source named, or asked for", () => {
    const code = [
      'if (source === "postcodes-io") a();',
      "const list = 'postal-code-list';",
      "if (placeSourceOf(organisation) === x) a();",
      'if (nearTakes(organisation) === "code") a();',
    ];
    expect(namings("a.ts", code.join("\n")).map((one) => one.split("  ")[0])).toEqual(["a.ts:1", "a.ts:2", "a.ts:3"]);
  });
});
