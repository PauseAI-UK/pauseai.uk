import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PERSONAL_TABLES, type OnErasure, type PersonalRows } from "@/lib/erasure/personal-tables";

// Erasing a supporter goes by a register of every table that holds
// something of one (lib/erasure/personal-tables.ts). This reads the schema
// the migrations leave, and fails on a table that's neither in the register
// nor on the list below of those that hold no one, so a new table can't be
// left out of erasure without anyone deciding so; and on a register entry
// the schema doesn't bear out: a column it finds rows by or blanks, or a
// cascade it counts on the database for.

/**
 * The tables that hold nothing of a supporter, each with why. A table that
 * comes to hold something of one moves to the register.
 */
const HOLD_NO_ONE: Record<string, string> = {
  // Politicians, who are public figures in their public role, and what we ask of and send them.
  notable_people: "politicians and other public figures",
  politicians: "politicians",
  politician_addresses: "politicians' and their offices' addresses",
  politician_domains: "the domains of politicians' addresses",
  asks: "what we ask politicians to do",
  ask_kind_statuses: "the answers a kind of ask can have",
  ask_statuses: "politicians' answers to our asks",
  letters_from_pauseai: "our own letters to politicians",
  letter_answers: "which of staff answered a politician's reply to a letter of ours",
  mailing_attachments: "the files of a mailing to politicians",
  one_off_thread_people: "which politicians a thread of one-off emails is with",
  // What staff write and set up, which is about no one.
  campaigns: "a campaign's name and ask",
  campaign_letters: "a campaign's letter, as staff wrote it",
  forms: "each form's name and what a yes on it covers",
  conferences: "a conference's name and nights",
  conference_events: "which Luma events are a conference's days",
  event_docs: "an event's planning document's link",
  broadcast_headers: "the place or picture a broadcast's header shows",
  text_pictures: "pictures staff uploaded for texts",
  whatsapp_templates: "our WhatsApp templates",
  whatsapp_template_variants: "the words of each template",
  waiting_room_links: "the WhatsApp community's invite link",
  signup_uploads:
    "an import of sign-ups: its file's name, date, counts and where collected, which shouldn't name anyone",
  // Staff, whose accounts go when they're removed, not by erasing a supporter.
  staff_accounts: "staff's accounts",
  gmail_connections: "staff's connected mailboxes",
  staff_permissions: "what each of staff can open",
  staff_sessions: "staff's sessions",
  staff_nav_seen: "which pages each of staff has seen",
  deals_with: "what each of staff is notified about",
  not_emailed: "what each of staff isn't emailed about",
  watchers: "which broadcasts, mailings and campaigns each of staff watches",
  event_owners: "which of staff owns each event",
  job_presses: "which of staff started a job",
  notifications: "what staff are told of, as counts, IDs and codes, never a person's name or address",
  notification_sends: "which of staff each notification was emailed to",
  // The site's own workings.
  organisations: "the organisations the site serves",
  organisation_keys: "each organisation's keys to outside services",
  luma_import_state: "where the Luma import got to",
  import_runs:
    "the jobs' runs, kept by job, not by person; what a run's words hold of someone by accident goes with it within a month",
  errors_seen:
    "errors, kept by error, not by person; what an error's words hold of someone by accident goes within a month",
  // Places and the press.
  postcode_places: "postcodes and where each is, with no one's name",
  named_places: "towns and where each is",
  city_places: "cities picked on a form and where each is, with no one's name",
  press_coverage: "press coverage of us",
  press_finds: "news articles the press survey found",
  press_outlets: "news outlets",
  press_search: "how far the press survey has searched",
  press_sources: "news sites",
};

type Column = { name: string; nullable: boolean };

/** What a schema says that the register leans on: each table's columns, and each foreign key that deletes its rows with the row they point at. */
type Schema = { tables: Map<string, Column[]>; cascades: Set<string> };

/** A cascade, as `cascades` holds it: the rows of `table` go with the row of `from` their `column` names. */
const cascade = (table: string, column: string, from: string) => `${table}.${column} -> ${from}`;

/** The tables, columns and cascading foreign keys of a schema, as pg_dump writes it. */
function schemaOf(sql: string): Schema {
  const tables = new Map(
    [...sql.matchAll(/^CREATE TABLE public\.(\w+) \(\n([\s\S]*?)\n\);/gm)].map(([, table, body]) => [
      table,
      body
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => !line.startsWith("CONSTRAINT "))
        .map((line) => ({ name: line.split(" ")[0], nullable: !line.includes(" NOT NULL") })),
    ]),
  );
  const keys = sql.matchAll(
    /^ALTER TABLE ONLY public\.(\w+)\n\s+ADD CONSTRAINT \w+ FOREIGN KEY \((\w+)[^)]*\) REFERENCES public\.(\w+)\([^)]*\)([^;]*);/gm,
  );
  const cascades = new Set(
    [...keys]
      .filter(([, , , , rule]) => rule.includes("ON DELETE CASCADE"))
      .map(([, table, column, from]) => cascade(table, column, from)),
  );
  return { tables, cascades };
}

const WHERE = "PERSONAL_TABLES in lib/erasure/personal-tables.ts";

/** The tables declared wrongly: in neither list, in both, or in one though the schema has no such table. */
function undeclared(schema: Schema, register: Record<string, unknown>, noOne: Record<string, string>): string[] {
  const declared = [...new Set([...Object.keys(register), ...Object.keys(noOne)])];
  return [
    ...[...schema.tables.keys()]
      .filter((table) => !declared.includes(table))
      .map(
        (table) =>
          `${table}: say what it holds of a supporter, and what erasing them does to it, in ${WHERE}; or, if it holds no one, add it to HOLD_NO_ONE in tests/checks/personal-tables.test.ts with why`,
      ),
    ...Object.keys(register)
      .filter((table) => table in noOne)
      .map((table) => `${table}: it's in ${WHERE} and in HOLD_NO_ONE, and can only be in one`),
    ...declared.filter((table) => !schema.tables.has(table)).map((table) => `${table}: the schema has no such table`),
  ];
}

/** What's wrong with blanking: a column `table` hasn't, or one that can't be null. */
function unblankable(schema: Schema, table: string, onErasure: OnErasure): string[] {
  if (onErasure.rows !== "blanked") return [];
  const columns = schema.tables.get(table) ?? [];
  return onErasure.columns.flatMap((name) => {
    const column = columns.find((one) => one.name === name);
    if (!column) return [`${table}.${name}: blanked, but the table has no such column`];
    return column.nullable ? [] : [`${table}.${name}: blanked, but the column is NOT NULL`];
  });
}

/** What the register says of its tables that `schema` doesn't bear out. */
function untrue(schema: Schema, register: Record<string, PersonalRows>): string[] {
  return Object.entries(register).flatMap(([table, { found, onErasure, except }]) => {
    const columns = (schema.tables.get(table) ?? []).map((column) => column.name);
    const wrong = [
      ...unblankable(schema, table, onErasure),
      ...except.flatMap((each) => unblankable(schema, table, each.onErasure)),
    ];
    if (found.by === "address") {
      const named = [found.email, found.number].filter((column) => column !== null);
      if (named.length === 0) wrong.push(`${table}: found by an address, but it names no column`);
      wrong.push(
        ...named
          .filter((column) => !columns.includes(column))
          .map((column) => `${table}.${column}: found by it, but the table has no such column`),
      );
      // Erasure builds a statement only to delete or blank what an address finds (byAddress() in erase.server.ts).
      if (onErasure.rows === "rewritten" || onErasure.rows === "not reached") {
        wrong.push(
          `${table}: found by an address, so its rows are deleted, blanked or kept; a statement of its own is found by "hand"`,
        );
      }
    }
    if (found.by === "cascade") {
      if (!schema.cascades.has(cascade(table, found.column, found.from))) {
        wrong.push(
          `${table}: no foreign key on ${found.column} deletes its rows with ${found.from}'s (ON DELETE CASCADE)`,
        );
      }
      if (register[found.from]?.onErasure.rows !== "deleted") {
        wrong.push(`${table}: it goes with ${found.from}'s rows, which ${WHERE} doesn't say are deleted`);
      }
      if (onErasure.rows !== "deleted") wrong.push(`${table}: a cascade deletes its rows, whatever else is said`);
    }
    return wrong;
  });
}

describe("the tables that hold something of a supporter", () => {
  const schema = schemaOf(readFileSync("netlify/database/schema.sql", "utf8"));

  it("are each in erasure's register, every other table being listed as holding no one", () => {
    expect(undeclared(schema, PERSONAL_TABLES, HOLD_NO_ONE)).toEqual([]);
  });

  it("have the columns the register finds their rows by and blanks, and the cascades it counts on", () => {
    expect(untrue(schema, PERSONAL_TABLES)).toEqual([]);
  });

  it("reads the schema's columns, with those that can be null, and only the foreign keys that cascade", () => {
    const columns = (table: string) => schema.tables.get(table)!;
    expect(columns("unmatched_mail").find((column) => column.name === "sender")).toEqual({
      name: "sender",
      nullable: true,
    });
    expect(columns("preference_links").find((column) => column.name === "address")).toEqual({
      name: "address",
      nullable: false,
    });
    // A table's constraints aren't columns.
    expect(columns("preference_links").map((column) => column.name)).toEqual([
      "token_hash",
      "address",
      "created_at",
      "expires_at",
      "org_id",
    ]);
    expect(schema.cascades.has(cascade("waiting_room_messages", "person_id", "waiting_room"))).toBe(true);
    // Deleting a form entry leaves its place in the waiting room, without the entry (ON DELETE SET NULL).
    expect(schema.cascades.has(cascade("waiting_room", "entry_id", "form_entries"))).toBe(false);
    // A key of two columns is known by its first: a letter's kind is only there to hold the two tables together.
    expect(schema.cascades.has(cascade("letters_from_supporters", "id", "letters"))).toBe(true);
  });

  // A schema made up for the two tests below: people, their signatures, and pledges that go with their person.
  const made: Schema = {
    tables: new Map([
      ["people", [{ name: "id", nullable: false }]],
      [
        "signatures",
        [
          { name: "id", nullable: false },
          { name: "person_id", nullable: true },
          { name: "email", nullable: false },
        ],
      ],
      ["pledges", [{ name: "person_id", nullable: false }]],
    ]),
    cascades: new Set([cascade("pledges", "person_id", "people")]),
  };

  it("would spot a new table, one declared twice, and one that's gone", () => {
    expect(undeclared(made, { people: {}, pledges: {}, notes: {} }, { pledges: "promises", staff: "staff's" })).toEqual(
      [
        `signatures: say what it holds of a supporter, and what erasing them does to it, in ${WHERE}; or, if it holds no one, add it to HOLD_NO_ONE in tests/checks/personal-tables.test.ts with why`,
        `pledges: it's in ${WHERE} and in HOLD_NO_ONE, and can only be in one`,
        "notes: the schema has no such table",
        "staff: the schema has no such table",
      ],
    );
  });

  it("would spot a column or a cascade the schema hasn't, and an entry erasure builds nothing for", () => {
    const deleted = { rows: "deleted" } as const;
    const entry = (found: PersonalRows["found"], onErasure: OnErasure = deleted): PersonalRows => ({
      holds: "",
      found,
      onErasure,
      except: [],
    });
    // As the schema has it: a signature's address is found and deleted, and a pledge goes with its person.
    expect(
      untrue(made, {
        people: entry({ by: "hand", how: "" }),
        signatures: entry({ by: "address", email: "email", number: null }),
        pledges: entry({ by: "cascade", from: "people", column: "person_id" }),
        kept: entry({ by: "nothing" }, { rows: "kept", why: "" }),
      }),
    ).toEqual([]);
    expect(
      untrue(made, {
        people: entry({ by: "hand", how: "" }, { rows: "kept", why: "" }),
        signatures: {
          ...entry({ by: "cascade", from: "people", column: "person_id" }, { rows: "blanked", columns: ["email"] }),
          except: [{ which: "", onErasure: { rows: "blanked", columns: ["person_id", "name"] } }],
        },
      }),
    ).toEqual([
      "signatures.email: blanked, but the column is NOT NULL",
      "signatures.name: blanked, but the table has no such column",
      "signatures: no foreign key on person_id deletes its rows with people's (ON DELETE CASCADE)",
      `signatures: it goes with people's rows, which ${WHERE} doesn't say are deleted`,
      "signatures: a cascade deletes its rows, whatever else is said",
    ]);
    expect(
      untrue(made, {
        signatures: entry({ by: "address", email: "address", number: "number" }, { rows: "rewritten", how: "" }),
        gone: entry({ by: "address", email: null, number: null }, { rows: "blanked", columns: ["email"] }),
        orphans: entry({ by: "cascade", from: "nowhere", column: "id" }),
      }),
    ).toEqual([
      "signatures.address: found by it, but the table has no such column",
      "signatures.number: found by it, but the table has no such column",
      'signatures: found by an address, so its rows are deleted, blanked or kept; a statement of its own is found by "hand"',
      "gone.email: blanked, but the table has no such column",
      "gone: found by an address, but it names no column",
      "orphans: no foreign key on id deletes its rows with nowhere's (ON DELETE CASCADE)",
      `orphans: it goes with nowhere's rows, which ${WHERE} doesn't say are deleted`,
    ]);
  });
});
