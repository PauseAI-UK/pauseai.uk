// A Postgres database for each test file that needs one, a copy of the
// migrated template (tests/vitest.global-setup.node.ts). See docs/testing.md.
import { afterAll, beforeAll, beforeEach, describe, inject, onTestFinished, vi } from "vitest";
import { MADE_BY_STAFF } from "@/lib/campaign-kinds";
import { closeDb, query, queryAsOwner } from "@/lib/server/db.server";
import { insertSql, type Added, type Row, type Table } from "./build";
import { addToLuma, giveLuma, type FlowLuma } from "@/lib/server/fixtures/flow-luma";
import { encryptToken } from "@/lib/email/gmail-tokens.server";
import { copyDatabase, databaseUrl, dropDatabase, freshDatabase } from "@/scripts/fresh-database.mjs";

/**
 * describe() for tests that need the database. Netlify's build runs the unit
 * tests with no Postgres, so they're skipped there; CI and local machines
 * have one, and run them.
 */
export const describeWithDatabase = describe.skipIf(process.env.NETLIFY === "true");

/**
 * Options for a test that makes or drops databases itself, in psql, or
 * applies a migration and every one after it with migrate(), slower with each
 * migration added. Under a second or two alone, but over 6s has been seen
 * while every other test file makes its database on a loaded machine, past
 * the 5s default.
 */
export const MAKES_DATABASES = { timeout: 30_000 };

/**
 * The time each test of a file with its own database is given. Such a test
 * runs the site's jobs, as an import or a send, for its rows: up to about a
 * second in a full run, and over five, Vitest's default, with two
 * checkouts' full runs at once on a machine loaded to three times its
 * cores. A test that timed out goes on with its queries while the next
 * begins, which then fails on its rows.
 */
const DATABASE_TEST = 30_000;

/**
 * The time a hook that makes or drops a test file's database is given. Over
 * 30s has been seen dropping one with several storyboards' builds and test
 * runs alongside, on a machine loaded to four times its cores.
 */
const DATABASE_HOOK = 60_000;

/**
 * The tables not truncated before each test: those whose rows the migrations
 * seed, which tests read and leave alone (the organisations, the asks and campaigns, and their
 * statuses, and the forms), and those emptied by a DELETE instead: the mailings, and the
 * campaigns' letters, of only those a test wrote, and the WhatsApp templates and their variants, as
 * truncating them would take the imported mailings that refer to them. Every
 * other table in the database is truncated, but the press survey's one row,
 * how far it has searched, which is set back to where the migration starts
 * it.
 */
const SEEDED = [
  "organisations",
  "ask_kind_statuses",
  "asks",
  "campaigns",
  "campaign_letters",
  "forms",
  "mailings",
  "whatsapp_templates",
  "whatsapp_template_variants",
  "press_search",
];

/**
 * Tables emptied by DELETE once the mailings a test wrote are gone, as the
 * mailings refer to them: truncating them would take the imported mailings
 * too, by CASCADE.
 */
const MAILINGS_REFER_TO = ["text_pictures"];

/**
 * Gives this test file its own database, empty before each test: a copy of
 * the migrated template made once for the run (tests/vitest.global-setup.node.ts).
 * Call at the top of a describeWithDatabase block. Returns the database's
 * URL, once it's made, for a test that fills it with psql, as the seed data
 * is loaded.
 */
export function useTestDatabase(): { url: string } {
  vi.setConfig({ testTimeout: DATABASE_TEST });
  const name = `test_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
  const original = process.env.NETLIFY_DB_URL;
  const db = { url: "" };
  let tables = "";

  beforeAll(async () => {
    copyDatabase(name, inject("templateDatabase"));
    db.url = process.env.NETLIFY_DB_URL = databaseUrl(name);
    const rows = await queryAsOwner<{ name: string }>(
      "SELECT quote_ident(tablename) AS name FROM pg_tables WHERE schemaname = 'public' AND NOT tablename = ANY($1) ORDER BY 1",
      [[...SEEDED, ...MAILINGS_REFER_TO]],
    );
    tables = rows.map((row) => row.name).join(", ");
  }, DATABASE_HOOK);
  beforeEach(async () => {
    // A template filled to a year's size (`npm run query-costs -- --full-size`) keeps its rows, for its queries to be planned on.
    if (process.env.QUERY_COSTS_TEMPLATE) return;
    await queryAsOwner(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
    // The mailings written here; the imported ones come with the migrations.
    await queryAsOwner("DELETE FROM mailings WHERE body IS NOT NULL");
    // The campaigns made here, with their letters: the migrations' are pauseai.info's and the code's.
    await queryAsOwner("DELETE FROM campaigns WHERE kind = $1", [MADE_BY_STAFF]);
    // The campaigns' letters written here: the migrations' are published by no one.
    await queryAsOwner("DELETE FROM campaign_letters WHERE published_at IS NULL OR published_by IS NOT NULL");
    // A mailing left, as one a test took its words from, lets go of its template, which goes next.
    await queryAsOwner("UPDATE mailings SET template_id = NULL WHERE template_id IS NOT NULL");
    await queryAsOwner("DELETE FROM whatsapp_templates");
    await queryAsOwner("DELETE FROM whatsapp_template_variants");
    for (const table of MAILINGS_REFER_TO) await queryAsOwner(`DELETE FROM ${table}`);
    await queryAsOwner("UPDATE press_search SET searched_to = '2026-09-30'");
    // The kept supporters list, emptied with the tables it's made from.
    await queryAsOwner("REFRESH MATERIALIZED VIEW supporters_list_all");
  });
  afterAll(async () => {
    await closeDb();
    dropDatabase(name);
    process.env.NETLIFY_DB_URL = original;
  }, DATABASE_HOOK);
  return db;
}

/**
 * Gives this test file a database with only the migrations up to `upTo`
 * ("0012") applied, so a test can fill the old tables, then apply the next
 * migration with migrate() and see what it did. Returns the database's URL.
 * The site's role (site_queries) is given what 0197_organisations.sql gives
 * it, there before that migration, so query() works on the old tables, and
 * on those a later migration makes.
 */
export function useDatabaseUpTo(upTo: string): { url: string } {
  const name = `test_${process.pid}_upto_${upTo}`;
  const original = process.env.NETLIFY_DB_URL;
  const db = { url: "" };
  beforeAll(async () => {
    await closeDb();
    db.url = process.env.NETLIFY_DB_URL = freshDatabase(name, { upTo });
    for (const statement of SITE_ROLE_GRANTS) await queryAsOwner(statement);
  }, DATABASE_HOOK);
  afterAll(async () => {
    await closeDb();
    dropDatabase(name);
    process.env.NETLIFY_DB_URL = original;
  }, DATABASE_HOOK);
  return db;
}

/** What the site's role can do, as 0197_organisations.sql grants it, for a database migrated part way. */
const SITE_ROLE_GRANTS = [
  "GRANT USAGE ON SCHEMA public TO site_queries",
  "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO site_queries",
  "GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO site_queries",
  "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO site_queries",
  "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO site_queries",
];

/** Adds a row of `table` (tests/build.ts), its defaults filling what `row` leaves out, and returns it as added. */
export async function addRow<T extends Table>(table: T, row: Row<T>): Promise<Added<T>> {
  const [added] = await addRows(table, row);
  return added;
}

/** Adds rows of `table` (tests/build.ts), as addRow does, and returns them as added, in order: none for none. */
export async function addRows<T extends Table>(table: T, ...rows: Row<T>[]): Promise<Added<T>[]> {
  if (rows.length === 0) return [];
  return (await query<{ row: Added<T> }>(insertSql(table, rows))).map(({ row }) => row);
}

/** What a test's staff member opens: every part but Supporters' and Admin's, which keeps Scheduled jobs. */
export const POLITICIANS_AND_OUTREACH = ["politicians", "outreach", "admin/scheduled-jobs"];

/** Every part but Admin's, which keeps Scheduled jobs. */
export const ALL_BUT_ADMIN = ["supporters", ...POLITICIANS_AND_OUTREACH];

/** Gives `email` a staff account that opens `permissions` here, or sets what the one it has opens. */
export async function addStaff(
  email: string,
  permissions: readonly string[] = POLITICIANS_AND_OUTREACH,
): Promise<void> {
  await query("INSERT INTO staff_accounts (email, added_by) VALUES ($1, 'test') ON CONFLICT (email) DO NOTHING", [
    email,
  ]);
  await setStaffPermissions(email, permissions);
}

/** Sets what `email`'s staff account opens here, which it may not yet have a row for. */
export async function setStaffPermissions(email: string, permissions: readonly string[]): Promise<void> {
  await query(
    `INSERT INTO staff_permissions (email, permissions) VALUES ($1, $2)
     ON CONFLICT (email, org_id) DO UPDATE SET permissions = $2`,
    [email, permissions],
  );
}

/** Adds the rows of `table` that don't clash with one already there (insertSql's `ifNew`), and returns those added. */
export async function addNewRows<T extends Table>(table: T, ...rows: Row<T>[]): Promise<Added<T>[]> {
  if (rows.length === 0) return [];
  return (await query<{ row: Added<T> }>(insertSql(table, rows, true))).map(({ row }) => row);
}

/**
 * Puts `luma` on the fake Luma calendar as this test's part
 * (lib/server/fixtures/flow-luma.ts), alone unless it says otherwise, and
 * runs the Luma import, with Luma's key set, which copies it and links each guest to a
 * supporter, as it does in production. Gives the run's result.
 */
export async function importFromLuma(luma: FlowLuma) {
  addToLuma({ alone: true, ...luma });
  // The events given are read again, guests and hosts, as the next run would minutes on, whatever the clock.
  const given = [...(luma.events ?? []).map((event) => event.id), ...Object.keys(luma.guests ?? {})];
  await query("UPDATE luma_events SET guests_synced_at = NULL, hosts_synced_at = NULL WHERE id = ANY($1::text[])", [
    given,
  ]);
  // Loaded when it's used: most test files never import from Luma.
  const { importLuma } = await import("@/lib/events/luma-import.server");
  // Luma's key for the run alone, so the test's other code sees the environment it set.
  const key = process.env.LUMA_API_KEY;
  process.env.LUMA_API_KEY = "fixture";
  try {
    return await importLuma("test");
  } finally {
    if (key === undefined) delete process.env.LUMA_API_KEY;
    else process.env.LUMA_API_KEY = key;
  }
}

/**
 * The Luma import's run a day on, with `luma` as the whole of this test's
 * calendar now, alone unless it says otherwise: every event's guests read
 * again, and a full pass over the events due, so an event or a guest gone
 * from it is marked removed, as production's runs would by then. Gives the
 * run's result.
 */
export async function importFromLumaLater(luma: FlowLuma) {
  giveLuma({ alone: true, ...luma });
  await query("UPDATE luma_events SET guests_synced_at = NULL, hosts_synced_at = NULL");
  await query("UPDATE luma_import_state SET full_pass_at = NULL WHERE list = 'events'");
  return importFromLuma({});
}

type MpRow = {
  airtableId?: string | null;
  house?: string;
  name?: string;
  salutation?: string;
  constituency?: string | null;
  party?: string;
  email?: string | null;
  /** Makes them a test MP, found by this postcode. */
  testPostcode?: string;
  status?: string;
};

/** The asks the migrations add, which tests leave in place while deleting those they added. */
export const MIGRATION_ASKS = [
  "frontier-ai-letter",
  "deepmind-letter",
  "controlai-statement",
  "controlai-letter",
  "edinburgh-conference-2026",
  "go-to-parliament-oct-2026",
  "superintelligence-edm",
];

/**
 * Adds a politician straight into the tables, and returns their ID. Written
 * out rather than made by the builders (tests/build.ts), which know only the
 * schema as it is: a migration's test calls it on a database migrated only
 * part way (migration 0096's, in lib/letters/replies.server.test.ts).
 */
export async function addTestPolitician(row: MpRow = {}): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO notable_people (kind, airtable_id, name, salutation, email, status)
     VALUES ('politician', $1, $2, $3, $4, $5) RETURNING id::int AS id`,
    [
      row.airtableId === undefined ? "recPlaceholder" : row.airtableId,
      row.name ?? "Polly Placeholder",
      row.salutation ?? "Ms Placeholder",
      row.email === undefined ? "polly.placeholder.mp@parliament.uk" : row.email,
      row.status ?? "in_office",
    ],
  );
  await query(
    `INSERT INTO politicians (id, house, constituency, party, is_test, test_postcode) VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      id,
      row.house ?? "commons",
      row.constituency === undefined ? "Cities of London and Westminster" : row.constituency,
      row.party ?? "Labour (Co-op)",
      row.testPostcode !== undefined,
      row.testPostcode ?? null,
    ],
  );
  return id;
}

/**
 * A letter from a supporter, straight into the tables: its row, and its
 * sender's form entry. Returns its ID. Written out, as addTestPolitician is,
 * for migrations' tests on a database migrated only part way.
 */
export async function addTestLetter(letter: {
  politicianId: number;
  campaign?: string;
  status?: string;
  senderName?: string;
  senderEmail?: string;
  senderPostcode?: string;
  contactConsent?: boolean;
  subject?: string;
  postmarkMailbox?: string;
  createdAt?: string;
  sentAt?: string | null;
  repliedAt?: string | null;
}): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO letters (kind, notable_person_id, status, created_at, sent_at, replied_at)
     VALUES ('supporter', $1, $2, coalesce($3::timestamptz, now()), $4, $5) RETURNING id::int AS id`,
    [
      letter.politicianId,
      letter.status ?? "sent",
      letter.createdAt ?? null,
      letter.sentAt ?? null,
      letter.repliedAt ?? null,
    ],
  );
  // The first line's column, by its name in the schema under test: a migration's test runs this on a schema from
  // before address_first_line.
  const [{ firstLine }] = await query<{ firstLine: string }>(
    `SELECT column_name AS "firstLine" FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = 'form_entries'
       AND column_name IN ('address', 'address_first_line') ORDER BY column_name DESC LIMIT 1`,
  );
  const [entry] = await query<{ id: number }>(
    `INSERT INTO form_entries (form, created_at, name, email, ${firstLine}, postcode, contact_consent)
     SELECT 'email-your-mp', created_at, $2, $3, '1 Example Street', $4, $5 FROM letters WHERE id = $1
     RETURNING id::int AS id`,
    [
      id,
      letter.senderName ?? "Sam Sender",
      letter.senderEmail ?? "sam@example.com",
      letter.senderPostcode ?? "SW1A 1AA",
      letter.contactConsent ?? false,
    ],
  );
  await query(
    "INSERT INTO letters_from_supporters (id, entry_id, campaign, subject, postmark_mailbox) VALUES ($1, $2, $3, $4, $5)",
    [
      id,
      entry.id,
      letter.campaign ?? "regulate-letter-pm",
      letter.subject ?? "A letter",
      letter.postmarkMailbox ?? `reply-${id}`,
    ],
  );
  return id;
}

/** Testy McTestface MP (ZZ99ZZ), as the sync adds them, without statuses. */
export function addTestMp(email: string | null = "test-mp@parliament.example"): Promise<number> {
  return addTestPolitician({
    airtableId: null,
    name: "Testy McTestface MP",
    salutation: "Mr McTestface",
    constituency: "Testshire",
    party: "",
    email,
    testPostcode: "ZZ99ZZ",
  });
}

/** What CiviCRM says of a contact's member; each left out, it has none. */
export type TestContactDetails = {
  name?: string;
  city?: string;
  postcode?: string;
  joined?: string;
  intent?: string;
  phone?: string;
  newsletter?: string;
  gone?: string;
};

/**
 * Adds a UK chapter contact as a CiviCRM pull keeps it: every flag off, on
 * neither list unless `details` says, and everything seen first on `seen`.
 */
export async function addTestContact(
  id: number,
  email: string,
  details: TestContactDetails = {},
  seen = "2026-09-01T00:00:00Z",
): Promise<void> {
  await addRow("civicrm_contacts", {
    contact_id: id,
    email,
    first_name: details.name ?? null,
    city: details.city ?? null,
    postal_code: details.postcode ?? null,
    joined_date: details.joined ?? null,
    intent: details.intent ?? null,
    phone: details.phone ?? null,
    newsletter: details.newsletter ?? "not_on_list",
    gone_at: details.gone ?? null,
    first_seen_at: seen,
    ...Object.fromEntries(SINCE_COLUMNS.map((column) => [column, seen])),
  });
}

/** When each of a contact's flags and lists last changed, which addTestContact dates `seen`. */
const SINCE_COLUMNS = [
  "on_hold_since",
  "no_bulk_email_since",
  "do_not_email_since",
  "do_not_phone_since",
  "do_not_sms_since",
  "newsletter_since",
  "volunteer_updates_since",
] as const;

/**
 * Adds an entry straight into the audit log, of any action and details: only
 * what the reader of an entry needs, or an action logChange doesn't log.
 */
export async function addAuditEntry(actor: string, action: string, details: object): Promise<void> {
  await addRow("audit_log", { actor, action, details });
}

/** Runs `work` with the database unreachable, then reconnects. */
export async function withDatabaseDown<T>(work: () => Promise<T>): Promise<T> {
  const url = process.env.NETLIFY_DB_URL;
  await closeDb();
  process.env.NETLIFY_DB_URL = "postgresql://nobody@localhost/none?host=/nonexistent";
  try {
    return await work();
  } finally {
    await closeDb();
    process.env.NETLIFY_DB_URL = url;
  }
}

/** A test key for Gmail's tokens (GMAIL_TOKEN_KEY), the same in every test. */
export const TEST_GMAIL_TOKEN_KEY = Buffer.alloc(32, 1).toString("base64");

/**
 * Gives `email` a staff account with its Gmail connected, straight into the
 * table, read up to `historyId`. Its token is the Gmail fixture's
 * (lib/server/fixtures/fakes/google.ts), which knows the account by it.
 * Sets GMAIL_TOKEN_KEY and the OAuth client's settings; the test unstubs them.
 */
export async function connectTestGmail(email = "jo@pauseai.uk", historyId = "1000"): Promise<void> {
  vi.stubEnv("GMAIL_TOKEN_KEY", TEST_GMAIL_TOKEN_KEY);
  vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");
  await query(
    `WITH account AS (INSERT INTO staff_accounts (email, added_by) VALUES ($1, 'test') ON CONFLICT (email) DO NOTHING),
       place AS (INSERT INTO staff_permissions (email, permissions) VALUES ($1, '{}') ON CONFLICT (email, org_id) DO NOTHING)
     INSERT INTO gmail_connections (email, token, history_id) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET token = $2, connected_at = now(), history_id = $3`,
    [email, encryptToken(`fixture-refresh:${email}`), historyId],
  );
}

let refusals = 0;

/**
 * Makes the database refuse, till the test ends, each `write` (UPDATE or
 * INSERT) of `table` whose new row matches `when`, SQL on NEW, as if it
 * failed just then: for what happens when a write goes wrong partway. The
 * database lasts the whole file, so the trigger is dropped once the test
 * is done.
 */
export async function refuseWrites(table: string, when: string, write: "UPDATE" | "INSERT" = "UPDATE"): Promise<void> {
  const name = `refuse_write_${++refusals}`;
  await queryAsOwner(`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'the database went away'; END $$`);
  await queryAsOwner(
    `CREATE TRIGGER ${name} BEFORE ${write} ON ${table} FOR EACH ROW WHEN (${when}) EXECUTE FUNCTION ${name}()`,
  );
  onTestFinished(async () => {
    await queryAsOwner(`DROP TRIGGER ${name} ON ${table}`);
    await queryAsOwner(`DROP FUNCTION ${name}`);
  });
}
