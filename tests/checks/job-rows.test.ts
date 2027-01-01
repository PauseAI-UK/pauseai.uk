import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SKIP_DIRS } from "@/scripts/skip-dirs.mjs";

// Rows a job writes come from the job (docs/testing.md, "Rows a job
// writes"). A test's copy of a job drifts from it, so a flow shows staff a
// state production never reaches, and skips what the job works out on the
// way, such as which supporter a record is. This fails on a test that writes
// one of a job's tables itself, with a builder (tests/build.ts) or an
// INSERT: in a storyboard flow, any of JOB_TABLES; in a Vitest test, the
// Luma import's people and guests, which a test gets from the import as
// cheaply (importFromLuma in tests/database.ts). The exceptions below are
// states no job reaches in a test's time, each with why. The seed
// (tests/fixtures/*.sql) stays SQL, as most of its rows select the rows they
// belong to.

/** Each table a job or webhook writes, and what writes it, which the docs name too. */
export const JOB_TABLES: Record<string, string> = {
  luma_events: "the Luma import",
  luma_people: "the Luma import",
  luma_guests: "the Luma import",
  luma_event_hosts: "the Luma import",
  supporters: "linking (linkSupporters), after a form or an import",
  supporter_links: "linking (linkSupporters), after a form or an import",
  letter_replies: "reading Gmail, or Postmark's inbound webhook",
  broadcast_replies: "reading Gmail, or WhatsApp's webhook",
  one_off_threads: "reading Gmail",
  one_off_messages: "reading Gmail",
  one_off_thread_people: "reading Gmail",
  sends: "sending",
  email_sends: "sending",
  broadcast_messages: "sending",
  broadcast_message_events: "Postmark's and WhatsApp's webhooks, and reading Gmail",
  send_events: "Postmark's and WhatsApp's webhooks, and reading Gmail",
};

/** The tables a Vitest test may not write: those the Luma import's fake gives it as cheaply. */
const VITEST_TABLES = new Set(["luma_people", "luma_guests"]);

/** The rows a test writes that a job would, as "file  table", with why no job writes them in its time. */
const EXCEPTIONS = new Map<string, string>([
  ["tests/build.test.ts  luma_people", "it tests the builders themselves"],
  [
    "lib/supporters/facts.server.test.ts  luma_people",
    "records whose facts aren't worked out yet, which the import works out in the run that writes them",
  ],
  ["lib/supporters/facts.server.test.ts  luma_guests", "as its people"],
  [
    "lib/events/luma-import.server.test.ts  luma_people",
    "a contact a pass before left, where a run of its own would change the pass's cursor and state the test starts from",
  ],
  ["lib/supporters/form-entries.server.test.ts  luma_people", "a database migrated only to 0042"],
  ["lib/supporters/form-entries.server.test.ts  luma_guests", "a database migrated only to 0042"],
  [
    "lib/supporters/records.server.test.ts  luma_people",
    "Luma people not yet linked, for the tests of linking itself, and migration 0058's test on a database before it",
  ],
  ["lib/supporters/records.server.test.ts  luma_guests", "as its people"],
  [
    "tests/storyboard/broadcasts.spec.ts  broadcast_messages",
    "sends stopped part-way over hours: Postmark silent for twenty minutes, WhatsApp holding a copy a day",
  ],
  [
    "tests/storyboard/broadcasts.spec.ts  send_events",
    "what Postmark and WhatsApp said of those sends part-way, at their times",
  ],
  ["tests/storyboard/broadcasts.spec.ts  sends", "the day's thousands of sends before hello@'s daily limit"],
  ["tests/storyboard/broadcasts.spec.ts  email_sends", "as its sends"],
  [
    "tests/storyboard/replies.spec.ts  sends",
    "the letters inbox's thousands of sends for its daily limit; and a letter from before the letters inbox, sent by Postmark from its own address, which nothing sends now",
  ],
  ["tests/storyboard/replies.spec.ts  email_sends", "as its sends"],
  [
    "tests/storyboard/waiting-room.spec.ts  sends",
    "a link WhatsApp took, then failed as the day to reply was over, which sending checks for before a link goes, so nothing sends one now",
  ],
  ["tests/storyboard/waiting-room.spec.ts  send_events", "what WhatsApp said of that link"],
  [
    "tests/storyboard/email-settings.spec.ts  broadcast_messages",
    "a copy sent two months ago, older than a flow's fixed clock reaches",
  ],
  [
    "tests/storyboard/alliance-emails.spec.ts  broadcast_messages",
    "Dana's copy of March to Freeze AI's email, so its unsubscribe link opens its contact preferences without a broadcast scheduled and sent first",
  ],
  [
    "tests/storyboard/politicians.spec.ts  letter_replies",
    "a reply to an email copied from Airtable, which only the one-time import of old letters kept",
  ],
]);

/** A builder's call naming its table, an INSERT, or a call that adds an email's send (addEmailSends), at its line. */
const WRITES =
  /\badd(?:New)?Rows?(?:To)?\(\s*(?:[\w.]+\s*,\s*)?"([a-z_]+)"|\bINSERT INTO\s+([a-z_]+)|(?<!function )\baddEmailSends?(?:To)?\(/g;

const CODE_FILE = /\.[cm]?tsx?$/;

/** Each table a file writes, as "file  table", and the lines it does so on. */
function writesIn(path: string, text: string): { key: string; line: number }[] {
  return [...text.matchAll(WRITES)].map((match) => ({
    key: `${path}  ${match[1] ?? match[2] ?? "sends"}`,
    line: text.slice(0, match.index).split("\n").length,
  }));
}

/** Whether `path`, from the repo's root, is a storyboard flow's, or a Vitest test's or its helpers'. */
const isFlow = (path: string) => path.startsWith("tests/storyboard/");
const isTest = (path: string) => /\.test\.tsx?$/.test(path) || (path.startsWith("tests/") && !isFlow(path));

function files(dir: string, root = dir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : files(path, root);
    return CODE_FILE.test(entry.name) ? [path.slice(root.length + 1)] : [];
  });
}

/** Every job's table a test writes, but the exceptions', as "file:line  table"; and the exceptions nothing writes. */
export function jobRows(texts: Map<string, string>, exceptions = EXCEPTIONS) {
  const seen = new Set<string>();
  const found: string[] = [];
  for (const [path, text] of texts) {
    if (path === "tests/checks/job-rows.test.ts") continue;
    const banned = isFlow(path) ? new Set(Object.keys(JOB_TABLES)) : isTest(path) ? VITEST_TABLES : undefined;
    if (!banned) continue;
    for (const { key, line } of writesIn(path, text)) {
      if (!banned.has(key.split("  ")[1])) continue;
      seen.add(key);
      if (!exceptions.has(key)) found.push(`${path}:${line}  ${key.split("  ")[1]}`);
    }
  }
  return { found, unused: [...exceptions.keys()].filter((key) => !seen.has(key)) };
}

describe("rows a job writes", () => {
  it("come from the job, in every flow and test but the exceptions, each of which is still needed", () => {
    const root = process.cwd();
    const texts = new Map(files(root).map((path) => [path, readFileSync(join(root, path), "utf8")]));
    expect(jobRows(texts)).toEqual({ found: [], unused: [] });
  });

  it("finds a builder's row, an email's send or an INSERT of a job's table, a flow's of any and a test's of Luma's", () => {
    const texts = new Map([
      [
        "tests/storyboard/a.spec.ts",
        'addRowTo(db, "email_sends", {});\naddRowsTo(\n  db,\n  "notes", {});\naddEmailSendTo(db, {});',
      ],
      ["tests/storyboard/b.ts", "runSql(db, `INSERT INTO supporters (id) VALUES (1)`);"],
      ["lib/c.test.ts", 'await addRow("luma_guests", {});\nawait addRows("email_sends", {});'],
      ["lib/d.ts", 'addRow("luma_guests", {});'],
      ["tests/e.ts", "INSERT INTO luma_people (user_id) VALUES ('u')"],
    ]);
    const exceptions = new Map([
      ["tests/e.ts  luma_people", "made up"],
      ["tests/f.ts  luma_people", "gone"],
    ]);
    expect(jobRows(texts, exceptions)).toEqual({
      found: [
        "tests/storyboard/a.spec.ts:1  email_sends",
        "tests/storyboard/a.spec.ts:5  sends",
        "tests/storyboard/b.ts:1  supporters",
        "lib/c.test.ts:1  luma_guests",
      ],
      unused: ["tests/f.ts  luma_people"],
    });
  });
});
