// Rows for tests, the storyboard and the seed, a table's at a time, for
// what no job writes in a test (docs/testing.md, "Rows a job writes"). Each fills the columns a test leaves out
// with valid defaults, so a test names only what it's about, and is typed
// by the schema (columns.generated.ts), so a changed column is found by the
// type check at every row that names it, and fixed here for the rest.
//
// A builder makes one SQL statement, its values written into it, so the
// same row runs through query() in Vitest (addRow, in tests/database.ts)
// and through psql in the storyboard (addRowTo, in
// tests/storyboard/rows.ts). No database here.
import { JSON_COLUMNS, type Insert } from "./columns.generated";

/** SQL to put in a row as it is, such as `now() - interval '1 day'` or a subquery, rather than as a value. */
class Sql {
  constructor(readonly text: string) {}
}

/** SQL to put in a row as it is (Sql). */
export const sql = (text: string) => new Sql(text);

/** A table the builders know. */
export type Table = keyof Insert;

/** A column's value: of its type, or SQL. */
type Value<V> = V | Sql;

/** The columns of `T` an INSERT must give: those the database neither fills nor leaves null. */
type Required<T extends Table> = {
  [K in keyof Insert[T]]-?: object extends Pick<Insert[T], K> ? never : K;
}[keyof Insert[T]];

/** A row of `T` with every column optional, as a table's defaults give them. */
type Partial_<T extends Table> = { [K in keyof Insert[T]]?: Value<Insert[T][K]> };

/**
 * Each table's defaults: what a row gets for a column a test leaves out,
 * valid for the table's constraints. Only a column the database requires
 * and can't fill is here (Required), so a row a test leaves a column out of
 * has what it had without the builders: the database's default, or null.
 * Nor is one that joins the row to another, such as a letter's politician,
 * which a test always names.
 */
const DEFAULTS = {
  ask_statuses: { status: "yes", updated_by: "jo@pauseai.uk" },
  asks: { title: "An ask", kind: "letter", date: "2026-10-01" },
  audit_log: { actor: "jo@pauseai.uk", action: "test" },
  broadcast_answers: { draft_id: "draft-1", sent_by: "jo@pauseai.uk", status: "sent" },
  broadcast_message_events: { kind: "delivered" },
  broadcast_messages: { status: "sent" },
  broadcast_replies: {
    received_at: "2026-12-01T10:00:00Z",
    from_address: "jane.smith@example.com",
    subject: "Re: A mailing",
    automatic: false,
  },
  campaign_letters: { subject: "A letter", body: [] },
  civicrm_contacts: {
    email: "jane.smith@example.com",
    on_hold: false,
    on_hold_since: "2026-09-01T00:00:00Z",
    no_bulk_email: false,
    no_bulk_email_since: "2026-09-01T00:00:00Z",
    do_not_email: false,
    do_not_email_since: "2026-09-01T00:00:00Z",
    do_not_phone: false,
    do_not_phone_since: "2026-09-01T00:00:00Z",
    do_not_sms: false,
    do_not_sms_since: "2026-09-01T00:00:00Z",
    newsletter: "not_on_list",
    newsletter_since: "2026-09-01T00:00:00Z",
    volunteer_updates: "not_on_list",
    volunteer_updates_since: "2026-09-01T00:00:00Z",
  },
  conferences: { name: "PauseCon", created_by: "jo@pauseai.uk" },
  deals_with: { email: "jo@pauseai.uk", part: "admin/errors" },
  email_problems: { address: "jane.smith@example.com", kind: "hard", can_reset: false },
  email_sends: { provider: "postmark" },
  errors_seen: {
    kind: "route",
    route: "/staff",
    name: "Error",
    words: "Something went wrong",
    latest_words: "Something went wrong",
  },
  event_docs: { set_by: "jo@pauseai.uk" },
  event_owners: { owner: "jo@pauseai.uk", assigned_by: "rules" },
  form_entries: { form: "email-your-mp", name: "Jane Smith", contact_consent: false },
  import_runs: { job: "import-luma", status: "ok" },
  job_presses: { job: "tidy-logs", started_by: "jo@pauseai.uk" },
  letter_events: { status: "sent" },
  letter_replies: {
    account: "letters@pauseai.uk",
    from_address: "mp@parliament.uk",
    at: "2026-12-01T10:00:00Z",
    from_us: false,
    blob_key: "reply",
    size: 100,
  },
  letters: { kind: "supporter", status: "sent" },
  letters_from_supporters: { campaign: "regulate-letter-pm", subject: "A letter" },
  luma_events: { name: "An event", url: "an-event", start_at: "2027-02-27T10:00:00Z", access: "manage" },
  luma_guests: { approval_status: "approved", registered_at: "2026-12-01T10:00:00Z" },
  luma_people: { email: "jane.smith@example.com" },
  mailing_attachments: { filename: "a.pdf", content_type: "application/pdf", content: Buffer.from("PDF") },
  // By Gmail, as a mailing to politicians always is; a test of another provider names it.
  mailings: { title: "A mailing", audience: "supporters", channel: "email", provider: "gmail", state: "draft" },
  not_emailed: { email: "jo@pauseai.uk", part: "admin/errors" },
  notable_people: { kind: "politician", name: "Polly Placeholder" },
  notes: { body: "A note", written_by: "jo@pauseai.uk", created_at: "2026-12-01T10:00:00Z" },
  one_off_messages: {
    account: "letters@pauseai.uk",
    from_address: "mp@parliament.uk",
    addresses: [],
    at: "2026-12-01T10:00:00Z",
    from_us: false,
    blob_key: "message",
    size: 100,
  },
  one_off_threads: { latest_at: "2026-12-01T10:00:00Z" },
  open_letter_requests: {
    form: "cambridge-open-letter",
    name: "Jane Smith",
    email: "js123@cam.ac.uk",
    role: "undergraduate",
    show_name: false,
    contact_consent: false,
    expires_at: "2026-12-08T10:00:00Z",
  },
  open_letter_signatures: { role: "undergraduate", show_name: false },
  opt_outs: {
    address: "jane.smith@example.com",
    list: "all",
    source: "staff",
    source_ref: "jo@pauseai.uk",
    unsubscribed_at: "2026-12-01T10:00:00Z",
  },
  politician_addresses: { address: "House of Commons, London SW1A 0AA", source: "parliament" },
  politicians: { house: "commons" },
  preference_choices: { address: "jane.smith@example.com", way: "email", topic: "newsletter", wording: "Newsletter" },
  preference_links: { address: "jane.smith@example.com", expires_at: "2026-12-08T10:00:00Z" },
  press_coverage: { title: "A story", medium: "Article", created_by: "jo@pauseai.uk" },
  press_finds: { google_link: "https://news.google.com/a-story", title: "A story" },
  press_outlets: { name: "The Paper" },
  saved_filters: { list: "politicians", name: "A filter", params: {}, created_by: "jo@pauseai.uk" },
  signup_uploads: {
    filename: "signups.csv",
    signed_on: "2026-12-01",
    imported: 0,
    held_back: 0,
    uploaded_by: "jo@pauseai.uk",
    uploaded_at: "2026-12-01T10:00:00Z",
  },
  staff_accounts: { added_by: "test" },
  supporter_links: { matched_by: "email", matched_value: "jane.smith@example.com" },
  waiting_room: { number: "+447700900123" },
  waiting_room_links: { set_by: "jo@pauseai.uk" },
  waiting_room_messages: { at: "2026-12-01T10:00:00Z", ours: false },
  watchers: { email: "jo@pauseai.uk", why: "created" },
  whatsapp_template_variants: { body: {}, status: "approved" },
  sends: { purpose: "mailing", outcome: "sent", provider: "postmark", went_as: "email" },
  unreachable_numbers: { provider: "whatsapp", number: "+447700900001" },
} satisfies { [T in Table]?: Pick<Partial_<T>, Required<T>> };

/** The columns `T`'s defaults give. */
type Defaulted<T extends Table> = T extends keyof typeof DEFAULTS ? keyof (typeof DEFAULTS)[T] : never;

/** Each column of `T`, of its type or SQL, optional where the database fills it. */
type Columns<T extends Table> = { [K in keyof Insert[T]]: Value<Insert[T][K]> };

/** A row of `T` as a builder takes it: every column the database or the defaults fill is optional. */
export type Row<T extends Table> = Omit<Columns<T>, Defaulted<T>> &
  Partial<Pick<Columns<T>, Extract<keyof Insert[T], Defaulted<T>>>>;

/** `value` as an SQL literal, for column `column` of `table`: JSON for a json column, an array literal for an array. */
export function literal(table: Table, column: string, value: unknown): string {
  if (value instanceof Sql) return value.text;
  if (value === null || value === undefined) return "NULL";
  if (JSON_COLUMNS[table]?.includes(column)) return `${quote(JSON.stringify(value))}::jsonb`;
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) return quote(value.toISOString());
  if (Buffer.isBuffer(value)) return `'\\x${value.toString("hex")}'::bytea`;
  if (Array.isArray(value)) return quote(`{${value.map(arrayElement).join(",")}}`);
  return quote(String(value));
}

/** Text as an SQL string literal: in single quotes, each one doubled. */
const quote = (text: string) => `'${text.replaceAll("'", "''")}'`;

/** One element of an array literal: null, or in double quotes with its quotes and backslashes escaped. */
function arrayElement(value: unknown): string {
  if (value === null) return "NULL";
  const text = value instanceof Date ? value.toISOString() : String(value);
  return `"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
}

/**
 * An INSERT of `rows` of `table`, each with its defaults for what it leaves
 * out, and the database's own for a column another row names, returning
 * each row as JSON, so a bigint comes back as a number. With `ifNew`, a row
 * that clashes with one already there is left out, as ON CONFLICT DO
 * NOTHING, and isn't returned. A table whose every column the database
 * fills takes one row at a time.
 */
export function insertSql<T extends Table>(table: T, rows: Row<T>[], ifNew = false): string {
  const defaults = (DEFAULTS as { [K in Table]?: Record<string, unknown> })[table] ?? {};
  const full = rows.map((row) => ({ ...defaults, ...row }) as Record<string, unknown>);
  const columns = [...new Set(full.flatMap((row) => Object.keys(row)))];
  const returning = `${ifNew ? "ON CONFLICT DO NOTHING " : ""}RETURNING to_jsonb(${table}.*) AS row`;
  if (columns.length === 0) {
    if (rows.length !== 1) throw new Error(`One row of ${table} at a time: every column is the database's`);
    return `INSERT INTO ${table} DEFAULT VALUES ${returning}`;
  }
  const values = full.map(
    (row) =>
      `(${columns.map((column) => (row[column] === undefined ? "DEFAULT" : literal(table, column, row[column]))).join(", ")})`,
  );
  return `INSERT INTO ${table} (${columns.join(", ")}) VALUES ${values.join(", ")} ${returning}`;
}

/** The columns only an email's send has, kept in email_sends beside its row of sends. */
const EMAIL_ONLY = ["sender", "rfc_message_id", "gmail_thread_id", "subject", "imported"] as const;

/** An email's send as a test names it: its columns of sends and of email_sends together. */
export type EmailSendRow = Omit<Row<"sends">, "went_as"> & Pick<Row<"email_sends">, (typeof EMAIL_ONLY)[number]>;

/**
 * An INSERT of one email's send, its row of sends, went as an email and to
 * Jane Smith unless it says whom, and its row of email_sends, by the same
 * provider; returning its row of sends as JSON, as insertSql does.
 */
export function emailSendSql(row: EmailSendRow): string {
  const send: Record<string, unknown> = { address: "jane.smith@example.com" };
  const email: Record<string, unknown> = {};
  for (const [column, value] of Object.entries(row)) {
    if ((EMAIL_ONLY as readonly string[]).includes(column)) email[column] = value;
    else send[column] = value;
  }
  const columns = Object.keys(email);
  const values = columns.map((column) => `, ${literal("email_sends", column, email[column])}`).join("");
  return `WITH send AS (${insertSql("sends", [{ ...send, went_as: "email" } as Row<"sends">])}),
    email AS (INSERT INTO email_sends (send_id, provider${columns.map((column) => `, ${column}`).join("")})
      SELECT (row->>'id')::bigint, row->>'provider'${values} FROM send)
    SELECT row FROM send`;
}

/** A row as an INSERT returns it (insertSql): each column, as JSON gives it. */
export type Added<T extends Table> = { [K in keyof Insert[T]]-?: Exclude<Insert[T][K], Date | undefined> };
