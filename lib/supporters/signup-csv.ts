// Reading a CSV of sign-ups, in the browser to show its columns and on the
// server to import it. It's liberal about how a file is written (separators,
// encodings, spellings of a heading, ways of saying yes) and has no opinion on
// what a column means beyond the names here: any other column is ignored.
import { townsHaveRegions, type Country } from "@/lib/organisations";
import { phoneNumber, type PhoneNumber } from "@/lib/phone";
import type { FormName } from "./forms";
import { postalCodeFromSpreadsheet } from "@/lib/postal-codes";

/** What a column of a file can go into. */
export const SIGNUP_FIELDS = ["name", "email", "phone", "postcode", "town", "state"] as const;
export type SignupField = (typeof SIGNUP_FIELDS)[number];

/** How a kind of upload works: everything the code asks of a kind is here, so a new kind is an entry. */
type SignupKindRules = {
  /** The form its people are entries of. An organisation offers the kinds whose form it has a row of `forms` for. */
  form: FormName;
  /** The column a file can't go in without, which also finds its headings. */
  required: "email" | "phone";
  /** The columns it takes. */
  fields: readonly SignupField[];
  /** Whether a yes/no column can sign its people up for an event. */
  events: boolean;
  /** Whether someone with an entry of its form from any earlier upload, whatever its date, is already imported, rather than only from one of the same date. */
  onceEver: boolean;
  /** Whether someone with "No bulk emails" is emailed how to lift it: for someone who has just signed one of our forms. */
  bulkNotice: boolean;
  /** Whether a row is held back for the email of someone erased: not for a form, which someone filling it in again comes back by on purpose. */
  holdsErasedEmails: boolean;
  /** Whether staff give the date its people signed up, which their entries are dated; else they're dated the day it's uploaded. */
  dated: boolean;
};

/**
 * What a file is of, and how each kind works: paper sign-up forms, each with
 * an email; a group of our WhatsApp community, each with a number and, if
 * their profile has one, a name, known by their number alone, so with no
 * email or postcode; or a bulk upload, a list of people from anywhere else,
 * each with an email, read as paper forms are, but with no phone, as it's a
 * yes to email alone and a number we hold is one we can text.
 */
export const SIGNUP_KIND = {
  paper: {
    form: "paper-signup",
    required: "email",
    fields: SIGNUP_FIELDS,
    events: true,
    onceEver: false,
    bulkNotice: true,
    holdsErasedEmails: false,
    dated: true,
  },
  whatsapp: {
    form: "whatsapp-community",
    required: "phone",
    fields: ["name", "phone", "town", "state"],
    events: false,
    onceEver: false,
    bulkNotice: false,
    holdsErasedEmails: false,
    dated: false,
  },
  bulk: {
    form: "bulk-upload",
    required: "email",
    fields: ["name", "email", "postcode", "town", "state"],
    events: false,
    onceEver: true,
    bulkNotice: false,
    holdsErasedEmails: true,
    dated: false,
  },
} as const satisfies Record<string, SignupKindRules>;

export type SignupKind = keyof typeof SIGNUP_KIND;
export const SIGNUP_KINDS = Object.keys(SIGNUP_KIND) as SignupKind[];

/** What a file of `kind` takes in `country`: a state only where a town is found with one (townsHaveRegions()). */
export function signupFields(kind: SignupKind, country: Country): readonly SignupField[] {
  return SIGNUP_KIND[kind].fields.filter((field) => field !== "state" || townsHaveRegions(country));
}

/** The headings each field goes by, as signupHeading() writes them. */
export const SIGNUP_FIELD_NAMES: Record<SignupField, readonly string[]> = {
  name: ["name", "full name", "your name", "names", "contact name", "supporter"],
  email: ["email", "email address", "e-mail", "e-mail address", "your email", "emails", "mail"],
  phone: ["phone", "phone number", "mobile", "mobile number", "telephone", "tel", "cell", "your phone"],
  postcode: ["postcode", "post code", "postal code", "zip", "zip code", "your postcode"],
  town: ["town", "city", "place"],
  state: ["state"],
};

/** The ways of writing yes and no in a cell, as yesNoOf() writes them. A blank is no. */
export const SIGNUP_YES = [
  "y",
  "yes",
  "yeah",
  "yep",
  "x",
  "✓",
  "✔",
  "☑",
  "✅",
  "true",
  "t",
  "1",
  "ticked",
  "tick",
  "checked",
  "on",
  "ok",
];
const SIGNUP_NO = [
  "n",
  "no",
  "nope",
  "false",
  "f",
  "0",
  "-",
  "–",
  "—",
  "n/a",
  "na",
  "none",
  "unticked",
  "unchecked",
  "off",
];

/** The largest file the page takes: under what a Server Action may be sent (next.config.ts), with room for the rest of the form. */
export const MAX_SIGNUP_FILE_BYTES = 4 * 1024 * 1024;

/** A file's first rows that can be titles over its headings. */
const ROWS_TO_FIND_HEADINGS = 10;
const MAX_NAME_LENGTH = 100;
/** The longest address SMTP allows. */
const MAX_EMAIL_LENGTH = 254;
/** Longer than any real postcode. */
const MAX_OPTIONAL_LENGTH = 100;
/** Loose: one @, something either side, a dot in the domain, nothing that would separate two addresses. */
const EMAIL_PATTERN = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
/** The first half of a UK postcode alone: "SE15", "M1", "EC1A". */
const OUTCODE_PATTERN = /^[A-Z]{1,2}\d[A-Z\d]?$/;

/** A heading as compared: lower case, no accents, no spaces or punctuation. */
export function signupHeading(heading: string): string {
  return heading
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const FIELD_OF_HEADING = new Map(
  SIGNUP_FIELDS.flatMap((field) => SIGNUP_FIELD_NAMES[field].map((name) => [signupHeading(name), field] as const)),
);

/** Whether a postcode, without its spaces, is only its first half. */
export function isOutcode(postcode: string): boolean {
  return OUTCODE_PATTERN.test(postcode.replace(/\s/g, "").toUpperCase());
}

/**
 * A file's text, whichever way a spreadsheet saved it: UTF-16 where its first
 * bytes say so, UTF-8 where it's valid, else Windows-1252, as Excel's "CSV" is.
 */
export function signupFileText(bytes: ArrayBuffer): string {
  const [first, second] = new Uint8Array(bytes);
  if (first === 0xff && second === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** The character separating a line's cells: whichever of comma, semicolon and tab it has most of, outside quotes. */
function separatorOf(text: string): string {
  const line =
    text
      .replace(/"[^"]*"/g, "")
      .split(/\r\n|\r|\n/)
      .find((row) => row.trim()) ?? "";
  const count = (separator: string) => line.split(separator).length;
  return [";", "\t"].reduce((best, separator) => (count(separator) > count(best) ? separator : best), ",");
}

/** One row of a file: the line it starts on, as a spreadsheet numbers them, and its cells, trimmed. */
type SignupRecord = { line: number; cells: string[] };

/** A cell as written, less what spreadsheets add: spaces, control characters, and the ="…" that keeps a leading zero. */
function cleanCell(cell: string): string {
  const text = cell.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return text.replace(/^="(.*)"$/, "$1").trim();
}

/** A CSV's rows, leaving out those with nothing in them. Quotes follow RFC 4180, with a stray one kept as written. */
function parseSignupCsv(text: string): SignupRecord[] {
  const body = text.replace(/^﻿/, "");
  const separator = separatorOf(body);
  const records: SignupRecord[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  const endRow = () => {
    cells.push(cleanCell(cell));
    cell = "";
    if (cells.some(Boolean)) records.push({ line: start, cells });
    cells = [];
    start = line;
  };
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === "\n" || c === "\r") {
      if (c === "\r" && body[i + 1] === "\n") i++;
      line++;
      if (quoted) cell += "\n";
      else endRow();
    } else if (quoted && c === '"' && body[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (c === '"' && (quoted || !cell.trim())) {
      quoted = !quoted;
    } else if (!quoted && c === separator) {
      cells.push(cleanCell(cell));
      cell = "";
    } else {
      cell += c;
    }
  }
  endRow();
  return records;
}

/** A column of a file: its heading, where it sits, what it goes into (null: ignored) and how many rows have a value. */
export type SignupColumn = { heading: string; index: number; field: SignupField | null; filled: number };

export type SignupFileRead =
  | { ok: true; columns: SignupColumn[]; rows: SignupRecord[] }
  /** Nothing in it, or no heading for what a person can't go in without: an email, or a number. */
  | { ok: false; reason: "empty" }
  | { ok: false; reason: "missing"; missing: "email" | "phone"; headings: string[] }
  /** Two columns that could each be the one thing, so reading either might be wrong. */
  | { ok: false; reason: "clash"; field: SignupField; headings: string[] };

/**
 * Reads a file's headings and rows, or says why it can't be read. Titles over
 * the headings are skipped: the headings are the first row with the column
 * the kind can't go in without, its email or its number.
 */
export function readSignupFile(text: string, kind: SignupKind, country: Country): SignupFileRead {
  const records = parseSignupCsv(text);
  if (records.length === 0) return { ok: false, reason: "empty" };
  const fields = signupFields(kind, country);
  const fieldOf = (heading: string) => {
    const field = FIELD_OF_HEADING.get(signupHeading(heading));
    return field && fields.includes(field) ? field : null;
  };
  const key = SIGNUP_KIND[kind].required;
  const found = records
    .slice(0, ROWS_TO_FIND_HEADINGS)
    .findIndex((record) => record.cells.some((cell) => fieldOf(cell) === key));
  const at = Math.max(found, 0);
  const headings = records[at].cells;
  const rows = records.slice(at + 1);

  const columns = headings.flatMap((heading, index): SignupColumn[] => {
    if (!heading) return [];
    return [{ heading, index, field: fieldOf(heading), filled: rows.filter((row) => row.cells[index]).length }];
  });

  for (const field of fields) {
    const same = columns.filter((column) => column.field === field);
    if (same.length > 1) return { ok: false, reason: "clash", field, headings: same.map((column) => column.heading) };
  }
  if (!columns.some((column) => column.field === key)) {
    return { ok: false, reason: "missing", missing: key, headings: columns.map((c) => c.heading) };
  }
  return { ok: true, columns, rows };
}

/** What a cell says, yes or no; "unread" if it's neither, which holds its row back. */
function yesNoOf(cell: string): "yes" | "no" | "unread" {
  const said = cell
    .toLowerCase()
    .replace(/[.!]+$/, "")
    .trim();
  if (!said || SIGNUP_NO.includes(said)) return "no";
  return SIGNUP_YES.includes(said) ? "yes" : "unread";
}

/**
 * The ignored columns that can link to an event: with a yes in them, and more
 * yeses and noes than anything else, so a column of free text that happens to
 * say "ticked" isn't offered.
 */
export function signupEventColumns(file: Extract<SignupFileRead, { ok: true }>): string[] {
  return file.columns
    .filter((column) => {
      if (column.field) return false;
      const said = file.rows
        .map((row) => row.cells[column.index])
        .filter(Boolean)
        .map(yesNoOf);
      const unread = said.filter((answer) => answer === "unread").length;
      return said.includes("yes") && said.length - unread > unread;
    })
    .map((column) => column.heading);
}

/** An address however it was written: "Jane <jane@example.com>", "mailto:", capitals, stray spaces and a full stop. */
function cleanEmail(cell: string): string {
  const inside = /<([^<>]*)>/.exec(cell)?.[1] ?? cell;
  return inside
    .replace(/^mailto:/i, "")
    .replace(/\s/g, "")
    .replace(/[.,;:]+$/, "")
    .toLowerCase();
}

/**
 * What's wrong with a row, of two sorts. A problem holds the whole row back:
 * nothing of it goes in. A warning leaves out one value, and the row goes in
 * without it. Each is the field whose cell is wrong, if one is, so the preview
 * shows that cell as the file had it, as an error or a warning.
 */
export const SIGNUP_PROBLEM_FIELDS = {
  "long-name": "name",
  "no-email": "email",
  "bad-email": "email",
  "same-email": "email",
  blocked: "email",
  "bad-phone": "phone",
  "no-phone": "phone",
  "same-phone": "phone",
  erased: "phone",
  "erased-email": "email",
  "unread-yes-no": null,
} as const satisfies Record<string, SignupField | null>;

export const SIGNUP_WARNING_FIELDS = {
  "bad-postcode": "postcode",
} as const satisfies Record<string, SignupField>;

/** Why a row can't go in. `value` and `column` are the cell that says so, for a yes or no it can't read. */
export type SignupRowProblem =
  | { kind: Exclude<keyof typeof SIGNUP_PROBLEM_FIELDS, "unread-yes-no"> }
  | { kind: "unread-yes-no"; value: string; column: string };

/** A value left out of a row that still goes in. */
export type SignupRowWarning = { kind: keyof typeof SIGNUP_WARNING_FIELDS };

/** A person as a row of the file gives them. */
export type SignupRow = {
  line: number;
  /** A WhatsApp member's profile name, or '' if they have none. */
  name: string;
  /** '' for a WhatsApp member. */
  email: string;
  phone: PhoneNumber | null;
  /** Their postal code as the organisation's country keeps one, or null for none, or one that can't be its. */
  postcode: string | null;
  /** Their town and its state, as the file has them: "Leeds", "Lexington, Kentucky". */
  city: string | null;
  /** A yes in the column linked to an event. */
  going: boolean;
  /** What holds the row back, or null if it goes in. */
  problem: SignupRowProblem | null;
  /** What's left out of a row that goes in. */
  warnings: SignupRowWarning[];
  /** Each cell the row has a field's column for, as the file has it, for showing one that's wrong. */
  given: Partial<Record<SignupField, string>>;
};

/** The fields whose cells are wrong in a row: the one its problem names, as an error, and its warnings'. */
export function signupWrongCells(row: Pick<SignupRow, "problem" | "warnings">): {
  error: SignupField | null;
  warnings: SignupField[];
} {
  return {
    error: row.problem ? SIGNUP_PROBLEM_FIELDS[row.problem.kind] : null,
    warnings: row.warnings.map((warning) => SIGNUP_WARNING_FIELDS[warning.kind]),
  };
}

/**
 * A phone number in international format, read as one of `country`'s where
 * it has no country code (phoneNumber()), a mobile whose leading zero a
 * spreadsheet dropped among them; null for a cell with none, and undefined
 * if it can't be read as one. WhatsApp's export marks a number's direction
 * with invisible characters, which go first.
 */
function cleanPhone(cell: string, country: Country): PhoneNumber | null | undefined {
  const given = cell.replace(/\p{Cf}/gu, "").trim();
  return given ? (phoneNumber(given, country) ?? undefined) : null;
}

/** An optional cell as kept: null when blank, or too long to be what it says. */
function optional(cell: string): string | null {
  return cell && cell.length <= MAX_OPTIONAL_LENGTH ? cell : null;
}

/** A row's town, and its state where the file has a column for one, as one place, as an entry's city holds it: "Lexington, Kentucky". */
function cityOf(town: string, state: string): string | null {
  return optional([town, state].filter(Boolean).join(", "));
}

/** A row's postal code as `country` keeps one, with any leading zeros a spreadsheet dropped put back (postalCodeFromSpreadsheet()), or null. */
function postcodeOf(cell: string, country: Country): string | null {
  const given = optional(cell.replace(/\s+/g, " "));
  return given && postalCodeFromSpreadsheet(given, country);
}

/** The people in a file, with `eventColumn` the column that says who's going to the upload's event. */
export function signupRows(
  file: Extract<SignupFileRead, { ok: true }>,
  eventColumn: string | null,
  country: Country,
): SignupRow[] {
  const column = (field: SignupField) => file.columns.find((c) => c.field === field);
  const event = file.columns.find((c) => c.heading === eventColumn);
  const emails = new Map<string, number>();
  const cleaned = file.rows.map((row) => {
    const cell = (field: SignupField) => {
      const found = column(field);
      return found ? (row.cells[found.index] ?? "") : "";
    };
    const email = cleanEmail(cell("email"));
    if (email) emails.set(email, (emails.get(email) ?? 0) + 1);
    return { row, cell, email };
  });
  return cleaned.map(({ row, cell, email }) => {
    const name = cell("name").replace(/\s+/g, " ");
    const phone = cleanPhone(cell("phone"), country);
    const postcode = postcodeOf(cell("postcode"), country);
    const answer = (from: SignupColumn | undefined) => (from ? (row.cells[from.index] ?? "") : "");
    const problem = ((): SignupRowProblem | null => {
      if (!email) return { kind: "no-email" };
      if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) return { kind: "bad-email" };
      if (emails.get(email)! > 1) return { kind: "same-email" };
      if (name.length > MAX_NAME_LENGTH) return { kind: "long-name" };
      if (phone === undefined) return { kind: "bad-phone" };
      if (event && yesNoOf(answer(event)) === "unread") {
        return { kind: "unread-yes-no", value: answer(event), column: event.heading };
      }
      return null;
    })();
    return {
      line: row.line,
      name,
      email,
      phone: phone ?? null,
      postcode,
      city: cityOf(cell("town"), cell("state")),
      going: yesNoOf(answer(event)) === "yes",
      problem,
      warnings: cell("postcode") && !postcode ? [{ kind: "bad-postcode" }] : [],
      given: givenCells(file, row),
    };
  });
}

/** A row's cells, by the field each column goes into, as the file has them. */
function givenCells(file: Extract<SignupFileRead, { ok: true }>, row: SignupRecord): SignupRow["given"] {
  return Object.fromEntries(file.columns.flatMap((c) => (c.field ? [[c.field, row.cells[c.index] ?? ""]] : [])));
}

/**
 * The people in a WhatsApp group's file: each a number, and the profile name
 * if there is one. A row is held back for a number that's missing or can't be
 * one; the server, which writes each number in full, holds back one on
 * another row too (planSignupUpload()).
 */
export function whatsappRows(file: Extract<SignupFileRead, { ok: true }>, country: Country): SignupRow[] {
  const cell = (row: SignupRecord, field: SignupField) => {
    const found = file.columns.find((c) => c.field === field);
    return found ? (row.cells[found.index] ?? "") : "";
  };
  return file.rows.map((row) => {
    const name = cell(row, "name").replace(/\s+/g, " ");
    const phone = cleanPhone(cell(row, "phone"), country);
    const problem = ((): SignupRowProblem | null => {
      if (phone === null) return { kind: "no-phone" };
      if (phone === undefined) return { kind: "bad-phone" };
      if (name.length > MAX_NAME_LENGTH) return { kind: "long-name" };
      return null;
    })();
    return {
      line: row.line,
      name,
      email: "",
      phone: phone ?? null,
      postcode: null,
      city: cityOf(cell(row, "town"), cell(row, "state")),
      going: false,
      problem,
      warnings: [],
      given: givenCells(file, row),
    };
  });
}

/** What the page sends to preview and import a file: the file itself, and what staff chose. */
export type SignupUploadInput = {
  kind: SignupKind;
  csv: string;
  filename: string;
  eventId: string | null;
  eventColumn: string | null;
  /** The date on the forms or the list, YYYY-MM-DD; for a WhatsApp group, the day it's uploaded. */
  signedOn: string;
  /** Where the forms were collected, the list's description, or the WhatsApp group's name. */
  note: string;
};

/** Where the uploads so far are listed, and each upload's own page, under that. */
export const SIGNUP_UPLOADS_PATH = "/staff/supporters/import-sign-ups/previous";
export const signupUploadPath = (id: number) => `${SIGNUP_UPLOADS_PATH}/${id}`;

/** What will happen to a person: one pile each. */
export const SIGNUP_PILES = ["held", "register", "going", "none", "done"] as const;
export type SignupPile = (typeof SIGNUP_PILES)[number];

/** A person in the preview. */
export type SignupPlanRow = SignupRow & {
  pile: SignupPile;
  /** How they're already a supporter, or null if they'll be a new one. */
  known: "email" | "mobile" | null;
  /** Whether they'll get a form entry, which an earlier upload of the same day's forms, or any earlier bulk upload, may have given them. */
  newEntry: boolean;
  /**
   * For a new entry: emailed a way to lift "No bulk emails", which stops what
   * they signed up for (`bulk`), which a bulk upload sends nobody, as it's
   * for someone who has just signed a form; or with "Do not email", never
   * hearing from us (`no-email`); or neither.
   */
  notice: "bulk" | "no-email" | null;
};

/** What finalising a file will do, for the preview, with what finalising checks hasn't changed. */
export type SignupPlan = {
  input: SignupUploadInput;
  eventName: string | null;
  rows: SignupPlanRow[];
  signature: string;
};

/** How many of a plan's people are in each pile. */
export function signupPileCounts(plan: Pick<SignupPlan, "rows">): Record<SignupPile, number> {
  const counts = Object.fromEntries(SIGNUP_PILES.map((pile) => [pile, 0])) as Record<SignupPile, number>;
  for (const row of plan.rows) counts[row.pile]++;
  return counts;
}
