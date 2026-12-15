import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { sql } from "@/tests/build";
import {
  addRow,
  addRows,
  addTestPolitician,
  connectTestGmail,
  describeWithDatabase,
  useTestDatabase,
} from "@/tests/database";
import { stubLettersInboxEnv } from "@/tests/gmail-sends";
import { addressForms, type FormPerson } from "@/lib/letters/one-off";
import { query, transaction } from "@/lib/server/db.server";
import {
  addPoliticianAddress,
  formExamples,
  politicianAliases,
  removePoliticianAddress,
  searchAddedAddresses,
} from "./aliases.server";
import { politicianProblems } from "./copy";

const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";

/** Every query the code under test runs, as it ran them, to see one's plan. */
const ran = vi.hoisted(() => ({ queries: [] as string[] }));
vi.mock("@/lib/server/db.server", async (original) => {
  const db = await original<typeof import("@/lib/server/db.server")>();
  return {
    ...db,
    query: (async (text: string, ...rest: unknown[]) => {
      ran.queries.push(text);
      return (db.query as (...args: unknown[]) => unknown)(text, ...rest);
    }) as typeof db.query,
  };
});

it("gives the address forms a politician's name and seat make, in their house's style, if theirs alone", () => {
  const people: FormPerson[] = [
    { id: 1, name: "Dame Meg Hillier", house: "commons", constituency: "Hackney South", inOffice: true },
    { id: 2, name: "Kate Forbes", house: "scottish-parliament", constituency: null, inOffice: true },
    { id: 3, name: "Luke Fletcher", house: "senedd", constituency: null, inOffice: true },
    { id: 4, name: "Jo Bloggs", house: "ni-assembly", constituency: null, inOffice: true },
    { id: 5, name: "Baroness Chakrabarti", house: "lords", constituency: null, inOffice: true },
    { id: 6, name: "Meg Hillier", house: "other", constituency: null, inOffice: false },
  ];
  const book = { addresses: new Map(), domains: new Map(), forms: addressForms(people) };
  expect(formExamples(book, people[0])).toEqual(["hackneysouth.mp@parliament.uk"]);
  expect(formExamples(book, { ...people[0], constituency: null })).toEqual([]);
  expect(formExamples(book, people[1])).toEqual(["kate.forbes.msp@parliament.scot"]);
  expect(formExamples(book, { ...people[1], constituency: "Skye" })).toEqual(["kate.forbes.msp@parliament.scot"]);
  expect(formExamples(book, people[2])).toEqual(["luke.fletcher@senedd.wales"]);
  expect(formExamples(book, people[3])).toEqual(["jo.bloggs@mla.niassembly.gov.uk"]);
  expect(formExamples(book, people[4])).toEqual([]);
  expect(formExamples(book, { ...people[0], name: "Hillier" })).toEqual(["hackneysouth.mp@parliament.uk"]);
  expect(formExamples(book, people[5])).toEqual([]);
});

it("gives an MP whose seat has an accent its address, as the book spells it", () => {
  const people: FormPerson[] = [
    { id: 1, name: "Llinos Medi", house: "commons", constituency: "Ynys Môn", inOffice: true },
    { id: 2, name: "Steve Witherden", house: "commons", constituency: "Montgomeryshire and Glyndŵr", inOffice: true },
  ];
  const book = { addresses: new Map(), domains: new Map(), forms: addressForms(people) };
  expect(formExamples(book, people[0])).toEqual(["llinos.medi.mp@parliament.uk", "ynysmon.mp@parliament.uk"]);
  expect(formExamples(book, people[1])).toEqual([
    "steve.witherden.mp@parliament.uk",
    "montgomeryshireandglyndwr.mp@parliament.uk",
  ]);
});

describeWithDatabase("a politician's aliases", () => {
  useTestDatabase();
  beforeEach(() => stubLettersInboxEnv());
  afterEach(() => vi.unstubAllEnvs());

  const politician = async () => {
    const id = await addTestPolitician();
    return {
      id,
      name: "Polly Placeholder",
      house: "commons" as const,
      constituency: "Cities of London and Westminster",
    };
  };

  it("lists each address and domain by where it came from, leaving out their email where it's repeated", async () => {
    const polly = await politician();
    const sync = (details: object) => ({ actor: "sync", action: "edit politician", details });
    await addRows(
      "audit_log",
      // A past address their body still lists: listed as theirs, not as past.
      sync({ id: polly.id, changed: { email: ["placeholderp@parliament.uk", "old.polly@example.com"] } }),
      sync({ id: polly.id, changed: { email: ["old.polly@example.com", "polly.placeholder.mp@parliament.uk"] } }),
      sync({ id: polly.id, changed: { name: ["Polly", "Polly Placeholder"] } }),
      // An address given where there was none: the none isn't a past address.
      sync({ id: polly.id, changed: { email: [null, "old.polly@example.com"] } }),
    );
    await addRows(
      "politician_addresses",
      { address: "polly.placeholder.mp@parliament.uk", notable_person_id: polly.id, added_by: null },
      { address: "placeholderp@parliament.uk", notable_person_id: polly.id, added_by: null },
      { address: "jane.smith@parliament.uk", notable_person_id: polly.id, source: "office", added_by: null },
      { address: "polly@example.com", notable_person_id: polly.id, source: "staff", added_by: "jo@pauseai.uk" },
      {
        address: "citiesoflondonandwestminster.mp@parliament.uk",
        notable_person_id: polly.id,
        source: "rejected",
        added_by: "jo@pauseai.uk",
      },
    );
    await addRow("politician_domains", { domain: "polly.example", notable_person_id: polly.id });
    expect(await politicianAliases({ ...polly, email: "Polly.Placeholder.MP@parliament.uk" })).toEqual({
      email: "Polly.Placeholder.MP@parliament.uk",
      // An import set it, and their body lists it.
      emailSource: { by: "body" },
      past: ["old.polly@example.com"],
      parliament: ["placeholderp@parliament.uk"],
      office: ["jane.smith@parliament.uk"],
      added: [{ address: "polly@example.com", addedBy: "jo@pauseai.uk", at: expect.any(Date), note: "" }],
      domains: ["polly.example"],
      forms: ["citiesoflondonandwestminster.mp@parliament.uk"],
    });
    const none = await politicianAliases({ ...polly, email: null });
    expect(none.emailSource).toBeNull();
    expect(none.parliament).toHaveLength(2);
  });

  it("says where their email came from: staff who set it last, with why, else their body's list, else Airtable, else nothing", async () => {
    const polly = await politician();
    const source = async (email: string | null) => (await politicianAliases({ ...polly, email })).emailSource;
    const edit = (actor: string, email: [string | null, string | null], note?: string) =>
      addRow("audit_log", {
        actor,
        action: "edit politician",
        details: { id: polly.id, name: "Polly", changed: { email }, ...(note && { note }) },
      });
    const fromAirtable = (on: boolean) =>
      query("UPDATE notable_people SET airtable_id = $2 WHERE id = $1", [polly.id, on ? "rec123" : null]);
    // Nothing logged and not from Airtable: nothing to say; nor with no email.
    await fromAirtable(false);
    expect(await source("polly@example.org")).toBeNull();
    // Copied from Airtable before the audit log: no entry, but their record is Airtable's.
    await fromAirtable(true);
    expect(await source("polly@example.org")).toEqual({ by: "airtable" });
    expect(await source(null)).toBeNull();
    // Added by Airtable's sync, with that email.
    await addRow("audit_log", {
      actor: "sync",
      action: "add politician",
      details: { id: polly.id, airtableId: "rec123", name: "Polly", email: "Polly@example.org" },
    });
    await fromAirtable(false);
    expect(await source("polly@example.org")).toEqual({ by: "airtable" });
    // Their body's list says more than Airtable did.
    await addRow("politician_addresses", { address: "polly@example.org", notable_person_id: polly.id });
    expect(await source("polly@example.org")).toEqual({ by: "body" });
    await query("DELETE FROM politician_addresses");
    await edit("jo@pauseai.uk", [null, "polly@example.org"], "Her office asked");
    await edit("sam@pauseai.uk", ["polly@example.org", "other@example.org"], "Wrong one");
    expect(await source("Polly@example.org")).toEqual({
      by: "staff",
      staff: "jo@pauseai.uk",
      at: expect.any(Date),
      note: "Her office asked",
    });
    // A staff member who added them by hand, with that email, says no why: who and when alone.
    await addRow("audit_log", {
      actor: "sam@pauseai.uk",
      action: "add politician",
      details: { id: polly.id, name: "Polly", email: "polly@example.org" },
    });
    expect(await source("polly@example.org")).toMatchObject({ by: "staff", staff: "sam@pauseai.uk", note: "" });
    // An import that set it since, of an address their body doesn't list, on a record that isn't Airtable's: nothing
    // to say.
    await edit("import-parliament", ["x@example.org", "polly@example.org"]);
    expect(await source("polly@example.org")).toBeNull();
  });

  /** The fake Gmail for policy@: searches find m1, from Polly's Gmail, one gone, and m2, from nobody; `refuse` answers a fetch of m2 as past the limit. */
  function mailbox(searched: string[], refuse: "quota" | "error" | null = null) {
    server.use(
      http.get(`${GMAIL}/messages`, ({ request }) => {
        searched.push(new URL(request.url).searchParams.get("q")!);
        return HttpResponse.json({ messages: [{ id: "m1" }, { id: "gone" }, { id: "m2" }] });
      }),
      http.get(`${GMAIL}/messages/gone`, () => new HttpResponse("{}", { status: 404 })),
      http.get(`${GMAIL}/messages/:id`, ({ request, params }) => {
        if (refuse && params.id === "m2")
          return refuse === "quota"
            ? HttpResponse.json({ error: { message: "Quota exceeded for quota metric" } }, { status: 403 })
            : HttpResponse.json({ error: { message: "Broken" } }, { status: 500 });
        const from = params.id === "m1" ? "Polly <polly.personal@example.com>" : "Nobody <nobody@example.com>";
        const headers = [
          { name: "From", value: from },
          { name: "To", value: "policy@pauseai.uk" },
          { name: "Subject", value: "Hello" },
          { name: "Message-ID", value: `<${String(params.id)}@example.org>` },
        ];
        const base = {
          id: params.id,
          threadId: `t-${String(params.id)}`,
          labelIds: ["INBOX"],
          internalDate: "1790000000000",
        };
        if (new URL(request.url).searchParams.get("format") === "raw") {
          const raw = `${headers.map((h) => `${h.name}: ${h.value}`).join("\r\n")}\r\n\r\nHi`;
          return HttpResponse.json({ ...base, raw: Buffer.from(raw).toString("base64url") });
        }
        return HttpResponse.json({ ...base, payload: { headers } });
      }),
      http.get(`${GMAIL}/threads/:id`, ({ params }) =>
        HttpResponse.json({ messages: [{ id: String(params.id).slice(2) }] }),
      ),
    );
  }

  const LATER = () => Date.now() + 60_000;
  const searchedAt = () => query<{ at: Date | null }>("SELECT searched_at AS at FROM politician_addresses");

  it("adds an address by hand, logged, linking what's kept with it, and leaves the search for later", async () => {
    const polly = await politician();
    const { id: thread } = await addRow("one_off_threads", { latest_at: sql("now()") });
    await addRow("one_off_messages", {
      thread_id: thread,
      account: "policy@pauseai.uk",
      gmail_message_id: "g",
      gmail_thread_id: "t",
      from_address: "polly.personal@example.com",
      addresses: ["polly.personal@example.com"],
      at: sql("now()"),
      blob_key: "x",
      size: 1,
      quoted_addresses: [],
      quoted_names: [],
    });
    expect(
      await addPoliticianAddress(polly.id, " Polly.Personal@Example.com ", "jo@pauseai.uk", "Her own address"),
    ).toEqual({
      added: true,
    });
    expect(await query("SELECT notable_person_id::int AS id FROM one_off_thread_people")).toEqual([{ id: polly.id }]);
    expect(await searchedAt()).toEqual([{ at: null }]);
    expect(await query("SELECT actor, details FROM audit_log WHERE action = 'add politician address'")).toEqual([
      {
        actor: "jo@pauseai.uk",
        details: { politicianId: polly.id, address: "polly.personal@example.com", note: "Her own address" },
      },
    ]);
    // Their aliases give the note of why, from the entry that added it.
    expect((await politicianAliases({ ...polly, email: null })).added).toEqual([
      {
        address: "polly.personal@example.com",
        addedBy: "jo@pauseai.uk",
        at: expect.any(Date),
        note: "Her own address",
      },
    ]);
    expect(
      await addPoliticianAddress(polly.id, "polly.personal@example.com", "jo@pauseai.uk", "Her own address"),
    ).toEqual({
      added: false,
      why: "exists",
    });
  });

  it("finds the note on each added address's entry by an index, not by reading the whole audit log", async () => {
    const polly = await politician();
    ran.queries = [];
    await politicianAliases({ ...polly, email: null });
    const notes = ran.queries.find((text) => text.includes("'add politician address'"));
    // With scans of whole tables priced out, as the log's length would price them, the plan shows what else it has.
    const plan = await transaction(async (db) => {
      await query("SET LOCAL enable_seqscan = off", [], db);
      return query<{ "QUERY PLAN": unknown }>(`EXPLAIN (FORMAT JSON) ${notes}`, [polly.id], db);
    });
    expect(JSON.stringify(plan)).toContain('"Index Name":"audit_log_politician"');
  });

  it("searches the kept mailboxes for each added address once, keeping its earlier mail", async () => {
    const polly = await politician();
    await connectTestGmail("policy@pauseai.uk");
    await connectTestGmail("jo@pauseai.uk");
    vi.stubEnv("POLICY_INBOX", "policy@pauseai.uk");
    const searched: string[] = [];
    mailbox(searched);
    expect(await searchAddedAddresses(LATER())).toEqual({ searched: 0, kept: 0, waiting: 0 });
    await addPoliticianAddress(polly.id, "polly.personal@example.com", "jo@pauseai.uk", "Her own address");
    expect(await searchAddedAddresses(LATER())).toEqual({ searched: 1, kept: 1, waiting: 0 });
    expect(searched).toEqual(['"polly.personal@example.com"']);
    expect(await query("SELECT notable_person_id::int AS id FROM one_off_thread_people")).toEqual([{ id: polly.id }]);
    expect((await searchedAt())[0].at).toBeInstanceOf(Date);
    // Searched once; added again, it's searched again, passing over what's kept.
    expect(await searchAddedAddresses(LATER())).toEqual({ searched: 0, kept: 0, waiting: 0 });
    await removePoliticianAddress(polly.id, "polly.personal@example.com", "jo@pauseai.uk");
    await addPoliticianAddress(polly.id, "polly.personal@example.com", "jo@pauseai.uk", "Her own address");
    expect(await searchAddedAddresses(LATER())).toEqual({ searched: 1, kept: 0, waiting: 0 });
  });

  it("passes over what another mailbox gave us, by its headers, without fetching it whole", async () => {
    const polly = await politician();
    await connectTestGmail("joseph@pauseai.uk");
    const searched: string[] = [];
    mailbox(searched);
    const { id: thread } = await addRow("one_off_threads", { latest_at: sql("now()") });
    await addRow("one_off_messages", {
      thread_id: thread,
      account: "policy@pauseai.uk",
      gmail_message_id: "p1",
      gmail_thread_id: "pt",
      rfc_message_id: "m1@example.org",
      from_address: "polly.personal@example.com",
      at: sql("now()"),
      blob_key: "k",
      size: 1,
      quoted_addresses: [],
      quoted_names: [],
    });
    // Fetching m1 whole, or its thread, would fail the search.
    server.use(
      http.get(`${GMAIL}/messages/m1`, ({ request }) =>
        new URL(request.url).searchParams.get("format") === "raw"
          ? new HttpResponse("{}", { status: 500 })
          : HttpResponse.json({
              id: "m1",
              threadId: "t-m1",
              labelIds: ["INBOX"],
              internalDate: "1790000000000",
              payload: {
                headers: [
                  { name: "From", value: "Polly <polly.personal@example.com>" },
                  { name: "Message-ID", value: "<m1@example.org>" },
                ],
              },
            }),
      ),
    );
    await addPoliticianAddress(polly.id, "polly.personal@example.com", "jo@pauseai.uk", "Her own address");
    const error = vi.spyOn(console, "error");
    expect(await searchAddedAddresses(LATER())).toEqual({ searched: 1, kept: 0, waiting: 0 });
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("stops when Gmail refuses for now, as a problem of the run, and carries on next time", async () => {
    const polly = await politician();
    await connectTestGmail("policy@pauseai.uk");
    vi.stubEnv("POLICY_INBOX", "policy@pauseai.uk");
    mailbox([], "quota");
    await addPoliticianAddress(polly.id, "polly.personal@example.com", "jo@pauseai.uk", "Her own address");
    await addPoliticianAddress(polly.id, "polly.other@example.com", "jo@pauseai.uk", "Her own address");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await searchAddedAddresses(LATER())).toEqual({ searched: 0, kept: 1, waiting: 2 });
    expect(error).toHaveBeenCalledWith(
      politicianProblems.addressNotSearched({ politician: polly.id }).what,
      expect.stringContaining("Quota exceeded"),
    );
    error.mockRestore();
    expect(await searchedAt()).toEqual([{ at: null }, { at: null }]);
    mailbox([]);
    expect(await searchAddedAddresses(LATER())).toEqual({ searched: 2, kept: 0, waiting: 0 });
  });

  it("starts on none past its time, and stops partway through one a little after", async () => {
    const polly = await politician();
    await connectTestGmail("policy@pauseai.uk");
    mailbox([]);
    await addPoliticianAddress(polly.id, "polly.personal@example.com", "jo@pauseai.uk", "Her own address");
    expect(await searchAddedAddresses(Date.now() - 1)).toEqual({
      searched: 0,
      kept: 0,
      waiting: 1,
      stopped: { by: "time" },
    });
    // Started in time, then past the time it may go on to before its first message.
    const now = vi.spyOn(Date, "now").mockReturnValueOnce(0).mockReturnValue(10_000_000_000_000);
    expect(await searchAddedAddresses(1_000)).toEqual({ searched: 0, kept: 0, waiting: 1, stopped: { by: "time" } });
    now.mockRestore();
    expect(await searchedAt()).toEqual([{ at: null }]);
  });

  it("marks an address searched after another failure, as a problem of the run", async () => {
    const polly = await politician();
    await connectTestGmail("policy@pauseai.uk");
    vi.stubEnv("POLICY_INBOX", "policy@pauseai.uk");
    mailbox([], "error");
    await addPoliticianAddress(polly.id, "polly.personal@example.com", "jo@pauseai.uk", "Her own address");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await searchAddedAddresses(LATER())).toMatchObject({ searched: 1, waiting: 0 });
    expect(error).toHaveBeenCalledWith(
      politicianProblems.addressNotSearched({ politician: polly.id }).what,
      expect.anything(),
    );
    error.mockRestore();
  });

  it("refuses what isn't an email address, one without a note of why, or a politician who isn't there", async () => {
    const polly = await politician();
    expect(await addPoliticianAddress(polly.id, "a@example.com", "jo@pauseai.uk", "  ")).toEqual({
      added: false,
      why: "note",
    });
    // The audit log refuses one too, but for an import's.
    const entry = (actor: string, details: object) =>
      query("INSERT INTO audit_log (actor, action, details) VALUES ($1, 'add politician address', $2)", [
        actor,
        details,
      ]);
    await expect(entry("jo@pauseai.uk", { politicianId: polly.id, address: "a@example.com" })).rejects.toThrow(
      /audit_log_edit_note/,
    );
    await entry("import-parliament", { politicianId: polly.id, address: "a@example.com" });
    expect(await addPoliticianAddress(polly.id, "not an address", "jo@pauseai.uk", "Her own address")).toEqual({
      added: false,
      why: "invalid",
    });
    // A politician no longer there.
    expect(await addPoliticianAddress(polly.id + 99, "a@example.com", "jo@pauseai.uk", "Her own address")).toEqual({
      added: false,
      why: "gone",
    });
    // The Lords' shared inbox is no one's own address.
    expect(
      await addPoliticianAddress(polly.id, "ContactHOLMember@parliament.uk", "jo@pauseai.uk", "Her own address"),
    ).toEqual({
      added: false,
      why: "shared",
    });
  });

  it("refuses an address that's already theirs: their email, one their body lists, their office's, or a form of their name", async () => {
    const polly = await politician();
    await addRows(
      "politician_addresses",
      { address: "listed@parliament.uk", notable_person_id: polly.id },
      { address: "aaron.lukas@parliament.uk", notable_person_id: polly.id, source: "office" },
    );
    for (const address of [
      "Polly.Placeholder.MP@parliament.uk",
      "listed@parliament.uk",
      "aaron.lukas@parliament.uk",
      "citiesoflondonandwestminster.mp@parliament.uk",
    ]) {
      expect(await addPoliticianAddress(polly.id, address, "jo@pauseai.uk", "Her own address"), address).toEqual({
        added: false,
        why: "exists",
      });
    }
    expect(await query("SELECT count(*)::int AS n FROM politician_addresses WHERE source = 'staff'")).toEqual([
      { n: 0 },
    ]);
    // With no email, the rest still counts.
    await query("UPDATE notable_people SET email = NULL WHERE id = $1", [polly.id]);
    expect(await addPoliticianAddress(polly.id, "listed@parliament.uk", "jo@pauseai.uk", "Her own address")).toEqual({
      added: false,
      why: "exists",
    });
  });

  it("removes only an address staff added, logged", async () => {
    const polly = await politician();
    await addRows(
      "politician_addresses",
      { address: "polly@example.com", notable_person_id: polly.id, source: "staff", added_by: "jo@pauseai.uk" },
      { address: "listed@parliament.uk", notable_person_id: polly.id, added_by: null },
    );
    expect(await removePoliticianAddress(polly.id, "listed@parliament.uk", "jo@pauseai.uk")).toBe(false);
    expect(await removePoliticianAddress(polly.id, " Polly@Example.com", "jo@pauseai.uk")).toBe(true);
    expect(await query("SELECT address FROM politician_addresses")).toEqual([{ address: "listed@parliament.uk" }]);
    expect(await query("SELECT 1 FROM audit_log WHERE action = 'remove politician address'")).toHaveLength(1);
  });

  it("removes a guessed office address for good, unlinking what it alone linked, until staff add it back", async () => {
    const polly = await politician();
    const { id: thread } = await addRow("one_off_threads", { latest_at: sql("now()") });
    await addRow("one_off_messages", {
      thread_id: thread,
      account: "policy@pauseai.uk",
      gmail_message_id: "g",
      gmail_thread_id: "t",
      from_address: "aaron.lukas@parliament.uk",
      addresses: ["aaron.lukas@parliament.uk"],
      at: sql("now()"),
      blob_key: "x",
      size: 1,
      quoted_addresses: [],
      quoted_names: [],
    });
    await addRow("politician_addresses", {
      address: "aaron.lukas@parliament.uk",
      notable_person_id: polly.id,
      source: "office",
    });
    await addRow("one_off_thread_people", { thread_id: thread, notable_person_id: polly.id });
    expect(await removePoliticianAddress(polly.id, "aaron.lukas@parliament.uk", "jo@pauseai.uk")).toBe(true);
    expect(await query("SELECT source, added_by AS by FROM politician_addresses")).toEqual([
      { source: "rejected", by: "jo@pauseai.uk" },
    ]);
    expect(await query("SELECT 1 FROM one_off_thread_people")).toEqual([]);
    expect((await politicianAliases({ ...polly, email: null })).office).toEqual([]);
    expect(
      await addPoliticianAddress(polly.id, "aaron.lukas@parliament.uk", "jo@pauseai.uk", "Her own address"),
    ).toMatchObject({
      added: true,
    });
    expect(await query("SELECT source FROM politician_addresses")).toEqual([{ source: "staff" }]);
    expect(await query("SELECT notable_person_id::int AS id FROM one_off_thread_people")).toEqual([{ id: polly.id }]);
  });
});
