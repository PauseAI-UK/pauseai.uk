import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// A date or a time on the staff pages, and in the emails staff get, is in
// the organisation's time zone and written its country's way
// (lib/staff-time.ts, lib/organisations.ts), so the staff pages' code names
// no time zone and no country's way of writing: it reads the organisation's
// (`organisation.timeZone`, `localeOf(organisation)`), which a server
// component has from requireStaff() or currentOrganisation(), a "use client"
// one from useOrganisation(), and a function from whoever calls it. This
// fails on London's zone or Britain's locale written into that code: the
// staff pages, the staff features' logic, the server's own code, the
// scheduled functions, and the helpers every staff list and date stands on.

/** A time zone or a locale written out, as the site's code was full of. */
const WRITTEN_OUT = /\bEurope\/London\b|\ben-GB\b/;

/** The files that may, each with why. */
const MAY: Record<string, string> = {
  "lib/staff-vocabulary.ts":
    "the language the staff pages' words are written in, for a number or a list in a sentence (STAFF_WORDS_LOCALE)",
  "lib/server/outside-services/google-news.server.ts": "the press survey searches Google News's British edition",
  "lib/server/outside-services/news-pages.server.ts": "it asks a news site for its page in British English",
};

/** What a fixture build answers in place of the outside services, whose times are theirs. */
const FIXTURES = "lib/server/fixtures";

const CODE_FILE = /\.[cm]?[jt]sx?$/;
const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;

/** Each staff feature's folder of logic, named as its folder of components is. */
const FEATURES = readdirSync("app/(staff)/staff/_components", { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => join("lib", entry.name))
  .filter((folder) => existsSync(folder));

/** The helpers at the top of lib/ that the staff pages' dates and lists stand on. */
const HELPERS = readdirSync("lib").filter((name) => /^(staff-.*|dated-groups|calendar-days)\.ts$/.test(name));

function codeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return path === FIXTURES ? [] : codeFiles(path);
    return CODE_FILE.test(entry.name) && !TEST_FILE.test(entry.name) ? [path] : [];
  });
}

/** Each line of `text`, a file's code, that writes a zone or a locale out, as `file:line  code`. */
function writtenOut(file: string, text: string): string[] {
  if (MAY[file]) return [];
  return text.split("\n").flatMap((line, i) => (WRITTEN_OUT.test(line) ? [`${file}:${i + 1}  ${line.trim()}`] : []));
}

describe("the staff pages' dates and times", () => {
  it("name no time zone or locale: they read the organisation's (organisation.timeZone, localeOf())", () => {
    const files = [
      ...codeFiles("app/(staff)"),
      ...FEATURES.flatMap(codeFiles),
      ...codeFiles("lib/server"),
      ...codeFiles("netlify"),
      ...HELPERS.map((name) => join("lib", name)),
    ];
    expect(files.length).toBeGreaterThan(500);
    expect(files.flatMap((file) => writtenOut(file, readFileSync(file, "utf8")))).toEqual([]);
  });

  it("each file that may is one of the site's, and still does", () => {
    for (const file of Object.keys(MAY)) expect(readFileSync(file, "utf8"), file).toMatch(WRITTEN_OUT);
  });

  it("would spot a zone or a locale written out, and leaves alone the organisation's", () => {
    const code = [
      'const day = at.toLocaleDateString("en-GB", { timeZone: "UTC" });',
      "const day = at.toLocaleDateString(localeOf(organisation), { timeZone: organisation.timeZone });",
      "const SQL = `SELECT (start_at AT TIME ZONE 'Europe/London')::date`;",
      'const SQL = "SELECT (start_at AT TIME ZONE $1::text)::date";',
    ];
    expect(writtenOut("lib/letters/x.ts", code.join("\n")).map((one) => one.split("  ")[0])).toEqual([
      "lib/letters/x.ts:1",
      "lib/letters/x.ts:3",
    ]);
    expect(writtenOut("lib/staff-vocabulary.ts", code.join("\n"))).toEqual([]);
  });
});
