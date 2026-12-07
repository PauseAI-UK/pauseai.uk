#!/usr/bin/env node
// The staff pages of the fake data a development database has
// (tests/fixtures/staff-data.sql, loaded by `npm run db:reset` with
// DATA_FIXTURES=1), each by its name and its path, so a page can be sent to
// whoever checks work on their own machine:
//
//   npm run fixture-urls                 every page
//   npm run fixture-urls -- broadcast    those whose kind, name or path has this in it
//
// It loads the fake data into a database of this checkout's own, as db:reset
// does, and reads the pages' rows from it. A row's id comes from the order the
// fake data is loaded in, so it's the same in a development database made
// from the same fake data; what's added there since gets ids after them.
import { fileURLToPath } from "node:url";
import { addFixtureData, addTestMps, freshDatabase, giveAdminSupporters, runSql } from "./fresh-database.mjs";

const DATABASE = "fixture_urls";

/** Each kind of page, and the rows of its table: path, then name. */
const PAGES = [
  {
    kind: "broadcast",
    sql: "SELECT '/staff/supporters/broadcasts/' || id, title || ' (' || channel || ', ' || state || ')' FROM mailings WHERE audience = 'supporters' ORDER BY id",
  },
  {
    kind: "mailing",
    sql: "SELECT '/staff/politicians/mailings/' || id, title || ' (' || channel || ', ' || state || ')' FROM mailings WHERE audience <> 'supporters' ORDER BY id",
  },
  {
    kind: "supporter",
    sql: "SELECT '/staff/supporters/people/' || id, coalesce(name, '(no name)') FROM supporters_list ORDER BY id",
  },
  {
    kind: "politician",
    sql: "SELECT '/staff/politicians/people/' || p.id, n.name || coalesce(', ' || p.constituency, '') FROM politicians p JOIN notable_people n USING (id) ORDER BY p.id",
  },
  { kind: "event", sql: "SELECT '/staff/outreach/events/' || id, name FROM luma_events ORDER BY start_at, id" },
  {
    kind: "sign-up upload",
    sql: "SELECT '/staff/supporters/import-sign-ups/previous/' || id, filename FROM signup_uploads ORDER BY id",
  },
  { kind: "error", sql: "SELECT '/staff/admin/errors/' || id, name FROM errors_seen ORDER BY id" },
];

/**
 * The lines to print: a heading for each kind of page with any `rows` (its
 * rows as runSql gives them, path and name, tab-separated), then a line for
 * each, padded so the names line up. With `match`, only the rows whose kind,
 * path or name has it in, ignoring case.
 *
 * @param {Record<string, string[]>} rows
 */
export function listing(rows, match = "") {
  const wanted = match.toLowerCase();
  const lines = [];
  for (const { kind } of PAGES) {
    const pages = (rows[kind] ?? [])
      .map((row) => row.split("\t"))
      .filter((page) => `${kind}\t${page.join("\t")}`.toLowerCase().includes(wanted));
    if (!pages.length) continue;
    const width = Math.max(...pages.map(([path]) => path.length));
    lines.push(
      `${lines.length ? "\n" : ""}${kind}s`,
      ...pages.map(([path, name]) => `  ${path.padEnd(width)}  ${name}`),
    );
  }
  return lines.length ? lines : [`No fixture page matches "${match}".`];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const url = freshDatabase(DATABASE);
  giveAdminSupporters(url);
  addTestMps(url, "test-mp@parliament.example");
  addFixtureData(url);
  const rows = Object.fromEntries(PAGES.map(({ kind, sql }) => [kind, runSql(DATABASE, sql)]));
  for (const line of listing(rows, process.argv[2])) console.log(line);
}
