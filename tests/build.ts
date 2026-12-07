// Rows for tests, the storyboard and the seed, a table's at a time
// (investments/fixture-data.md). Each fills the columns a test leaves out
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
export class Sql {
  constructor(readonly text: string) {}
}

/** SQL to put in a row as it is (Sql). */
export const sql = (text: string) => new Sql(text);

/** A table the builders know. */
export type Table = keyof Insert;

/** A column's value: of its type, or SQL. */
type Value<V> = V | Sql;

/** A row of `T` with every column optional, as a table's defaults give them. */
type Partial_<T extends Table> = { [K in keyof Insert[T]]?: Value<Insert[T][K]> };

/**
 * Each table's defaults: what a row gets for a column a test leaves out,
 * valid for the table's constraints. A column the database fills isn't
 * here, nor one that joins the row to another, such as a letter's
 * politician, which a test always names.
 */
const DEFAULTS = {
  ask_statuses: { status: "yes", updated_by: "jo@pauseai.uk" },
  audit_log: { actor: "jo@pauseai.uk", action: "test", details: {} },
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
  conferences: { name: "PauseCon", created_by: "jo@pauseai.uk" },
  deals_with: { email: "jo@pauseai.uk", category: "technical" },
  email_problems: { address: "jane.smith@example.com", kind: "hard", can_reset: false },
  email_sends: { purpose: "mailing", address: "jane.smith@example.com", outcome: "sent" },
  errors_seen: {
    kind: "route",
    route: "/staff",
    name: "Error",
    words: "Something went wrong",
    latest_words: "Something went wrong",
  },
  form_entries: { form: "email-your-mp", name: "Jane Smith", email: "jane.smith@example.com", contact_consent: false },
  import_runs: { job: "import-luma", status: "ok" },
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
  mailings: { title: "A mailing", audience: "supporters", channel: "email", state: "draft" },
  notable_people: { kind: "politician", name: "Polly Placeholder" },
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
  press_coverage: { title: "A story", medium: "Article", created_by: "jo@pauseai.uk" },
  press_finds: { google_link: "https://news.google.com/a-story", title: "A story" },
  press_outlets: { name: "The Paper" },
  staff_accounts: { added_by: "test" },
  supporter_links: { matched_by: "email", matched_value: "jane.smith@example.com" },
  whatsapp_template_variants: { body: {}, status: "approved" },
} satisfies { [T in Table]?: Partial_<T> };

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
 * each row as JSON, so a bigint comes back as a number. A table whose
 * every column the database fills takes one row at a time.
 */
export function insertSql<T extends Table>(table: T, ...rows: Row<T>[]): string {
  const defaults = (DEFAULTS as { [K in Table]?: Record<string, unknown> })[table] ?? {};
  const full = rows.map((row) => ({ ...defaults, ...row }) as Record<string, unknown>);
  const columns = [...new Set(full.flatMap((row) => Object.keys(row)))];
  const returning = `RETURNING to_jsonb(${table}.*) AS row`;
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

/** A row as an INSERT returns it (insertSql): each column, as JSON gives it. */
export type Added<T extends Table> = { [K in keyof Insert[T]]-?: Exclude<Insert[T][K], Date | undefined> };
