import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SignupPlan, SignupUploadInput } from "./signup-csv";
import { server } from "@/tests/fixtures/msw";
import { sql } from "@/tests/build";
import { addRow, addRows, describeWithDatabase, importFromLuma, useTestDatabase } from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import type { FlowLumaContact, FlowLumaGuest } from "@/lib/server/fixtures/flow-luma";
import { notifications } from "@/tests/notifications";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { query } from "@/lib/server/db.server";
import { eraseSupporter } from "@/lib/erasure/erase.server";
import { linkSupporters } from "./records.server";
import {
  finishSignupUpload,
  getSignupUpload,
  listSignupUploads,
  planSignupUpload,
  signupEventChoices,
  signupKinds,
} from "./signup-uploads.server";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";

const ADD = "https://public-api.luma.com/v1/events/guests/add";
const EVENT = "evt-march";
const BY = "jo@pauseai.uk";

/** An upload of `csv`, with no event, and forms dated the same day. */
const input = (csv: string, more: Partial<SignupUploadInput> = {}): SignupUploadInput => ({
  kind: "paper",
  csv,
  filename: "flyering.csv",
  eventId: null,
  eventColumn: null,
  signedOn: "2026-10-10",
  note: "Flyering",
  ...more,
});

async function event(id: string, startAt = "2099-11-21T12:00:00Z", access = "manage", removed: string | null = null) {
  await addRow("luma_events", { id, name: `The ${id}`, url: id, start_at: startAt, access, removed_at: removed });
}

/** A guest of the event on Luma, by their address, approved unless told otherwise. */
type Guest = { email: string; name?: string; status?: FlowLumaGuest["approval_status"]; phone?: string };

/** Imports the event from Luma, with `guests`, who registered now, and `contacts` following the calendar. */
async function lumaImport(guests: Guest[], contacts: FlowLumaContact[] = []) {
  const at = new Date().toISOString();
  await importFromLuma({
    events: [
      lumaEvent(EVENT, `The ${EVENT}`, "2099-11-21T12:00:00Z", null, {
        url: `https://luma.com/${EVENT}`,
        guests: guests.map(({ email, name = email, status = "approved", phone }) => ({
          ...lumaGuest(EVENT, { name, email }, at),
          approval_status: status,
          ...(phone && { phone_number: phone }),
        })),
      }),
    ],
    contacts,
  });
}

async function planOf(upload: SignupUploadInput): Promise<SignupPlan> {
  const plan = await planSignupUpload(upload);
  if ("ok" in plan) throw new Error(plan.reason);
  return plan;
}

/** Previews and imports a file, returning its upload's ID. */
async function imported(upload: SignupUploadInput): Promise<number> {
  const finished = await finishSignupUpload(upload, (await planOf(upload)).signature, BY);
  if (!("uploadId" in finished)) throw new Error("Not imported");
  return finished.uploadId;
}

const piles = (plan: SignupPlan) => plan.rows.map((row) => row.pile);

/** Two CiviCRM contacts: nb@example.com with "No bulk emails", and dne@example.com with "Do not email". */
async function civicrmHolds() {
  for (const [id, email, noBulk, doNotEmail] of [
    [1, "nb@example.com", true, false],
    [2, "dne@example.com", false, true],
  ] as const) {
    await addRow("civicrm_contacts", {
      contact_id: id,
      email,
      on_hold: false,
      on_hold_since: sql("now()"),
      no_bulk_email: noBulk,
      no_bulk_email_since: sql("now()"),
      do_not_email: doNotEmail,
      do_not_email_since: sql("now()"),
      do_not_phone: false,
      do_not_phone_since: sql("now()"),
      do_not_sms: false,
      do_not_sms_since: sql("now()"),
      newsletter: "subscribed",
      newsletter_since: sql("now()"),
      volunteer_updates: "not_on_list",
      volunteer_updates_since: sql("now()"),
    });
  }
}

describeWithDatabase("uploading sign-ups", () => {
  useTestDatabase();

  beforeEach(() => vi.stubEnv("LUMA_API_KEY", "key"));
  afterEach(() => vi.unstubAllEnvs());

  it("offers only events to come, on calendars we manage, soonest first", async () => {
    await event("evt-later", "2099-12-01T12:00:00Z");
    await event(EVENT);
    await event("evt-past", "2001-01-01T12:00:00Z");
    await event("evt-theirs", "2099-11-21T12:00:00Z", "view");
    await event("evt-gone", "2099-11-21T12:00:00Z", "manage", "2026-01-01T00:00:00Z");
    expect((await signupEventChoices()).map((choice) => choice.id)).toEqual([EVENT, "evt-later"]);
    expect((await signupEventChoices())[0].url).toBe(EVENT);
  });

  it("passes on why a file can't be read", async () => {
    expect(await planSignupUpload(input(""))).toEqual({ ok: false, reason: "empty" });
    const finished = await finishSignupUpload(input(""), "x", BY);
    expect(finished).toEqual({ ok: false, reason: "empty" });
  });

  it("refuses a date or an event that doesn't fit", async () => {
    await event(EVENT);
    const csv = "Name,Email,March\na,a@example.com,Y";
    const refused = { ok: false, reason: "bad-choice" };
    expect(await planSignupUpload(input(csv, { note: "  " }))).not.toEqual(refused);
    expect(await finishSignupUpload(input(csv, { note: "  " }), "x", BY)).toEqual(refused);
    expect(await planSignupUpload(input(csv, { signedOn: "soon" }))).toEqual(refused);
    expect(await planSignupUpload(input(csv, { signedOn: "2026-99-99" }))).toEqual(refused);
    expect(await planSignupUpload(input(csv, { eventId: EVENT }))).toEqual(refused);
    expect(await planSignupUpload(input(csv, { eventId: EVENT, eventColumn: "Name" }))).toEqual(refused);
    expect(await planSignupUpload(input(csv, { eventId: "evt-none", eventColumn: "March" }))).toEqual(refused);
  });

  it("sorts people by what will happen, and names the event", async () => {
    await lumaImport([
      { email: "going@example.com" },
      { email: "waiting@example.com", status: "waitlist" },
      { email: "declined@example.com", status: "declined" },
      { email: "left@example.com" },
    ]);
    // Gone from the guest list, as the import marks one Luma no longer lists.
    await query("UPDATE luma_guests SET removed_at = '2026-01-01T00:00:00Z' WHERE user_id = 'usr-left'");
    const problem = await addRow("email_problems", { address: "blocked@example.com", can_reset: true });
    await addRow("email_blocks", { address: "blocked@example.com", problem_id: problem.id });
    const plan = await planOf(
      input(
        `Name,Email,March,Colour
Going,going@example.com,Y,red
Waiting,waiting@example.com,Y,
Declined,declined@example.com,Y,
Left,left@example.com,Y,
New,new@example.com,Y,
Not,not@example.com,,
Blocked,blocked@example.com,Y,
Bad,bad,Y,`,
        { eventId: EVENT, eventColumn: "March" },
      ),
    );
    expect(piles(plan)).toEqual(["going", "going", "register", "register", "register", "none", "held", "held"]);
    expect(plan.rows.map((row) => row.problem?.kind ?? null).slice(-2)).toEqual(["blocked", "bad-email"]);
    expect(plan.eventName).toBe(`The ${EVENT}`);
    expect(plan.rows[0].known).toBe("email");
    expect(plan.rows[4].known).toBeNull();
  });

  it("knows someone by a number we hold or an earlier row's, a landline's too", async () => {
    await lumaImport([{ email: "held@example.com", phone: "+447700900111" }]);
    const plan = await planOf(
      input(`Name,Email,Phone
A,a@example.com,07700 900111
B,b@example.com,07700900222
C,c@example.com,+44 7700 900222
D,d@example.com,020 7946 0000
E,e@example.com,020 7946 0000`),
    );
    expect(plan.rows.map((row) => row.known)).toEqual(["mobile", null, "mobile", null, "mobile"]);
  });

  it("imports form entries, supporters and the note, with Luma's answers, and says so", async () => {
    // Someone going, and someone who follows the calendar.
    const now = new Date().toISOString();
    await lumaImport(
      [{ email: "going@example.com" }],
      [{ id: "other", user_id: "other", email: "other@example.com", name: "Other", created_at: now }],
    );
    let sent: unknown;
    server.use(
      // The event asks nothing of those who register.
      http.get("https://public-api.luma.com/v1/events/get", () =>
        HttpResponse.json({ require_approval: false, hosts: [], registration_questions: [] }),
      ),
      http.post(ADD, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ skipped: [{ email: "skip@example.com" }] });
      }),
    );
    const id = await imported(
      input(
        `Name,Email,Phone,Postcode,Town,Mailing list,March
Going,going@example.com,,,,,Y
New Person,new@example.com,07700900333,se15,Leeds,Y,Y
Skip,skip@example.com,,,,,Y
Not,not@example.com,,,,,
Bad,bad,,,,,Y`,
        { eventId: EVENT, eventColumn: "March", note: " Camden ", filename: "camden.csv" },
      ),
    );
    expect(sent).toEqual({
      event_id: EVENT,
      guests: [
        { email: "new@example.com", name: "New Person" },
        { email: "skip@example.com", name: "Skip" },
      ],
    });
    const upload = (await getSignupUpload(id))!;
    expect(upload).toMatchObject({
      filename: "camden.csv",
      signedOn: "2026-10-10",
      note: "Camden",
      eventName: `The ${EVENT}`,
      eventId: EVENT,
      imported: 4,
      heldBack: 1,
      uploadedBy: BY,
    });
    // What it did for each, kept as it did it: the guest known by their email, as the import linked them.
    expect(upload.people.map((p) => [p.email, p.newEntry, p.known, p.luma, p.supporterId !== null])).toEqual([
      ["going@example.com", true, "email", "going", true],
      ["new@example.com", true, null, "added", true],
      ["skip@example.com", true, null, "skipped", true],
      ["not@example.com", true, null, null, true],
    ]);
    // The event's guests read again at the next run, which it starts on Netlify.
    const [synced] = await query<{ at: Date | null }>("SELECT guests_synced_at AS at FROM luma_events WHERE id = $1", [
      EVENT,
    ]);
    expect(synced.at).toBeNull();
    const consents = await query<{ consent: boolean }>(
      "SELECT contact_consent AS consent FROM form_entries WHERE form = 'paper-signup' ORDER BY id",
    );
    expect(consents.map((row) => row.consent)).toEqual([true, true, true, true]);
    expect(upload.people[1]).toMatchObject({ phone: "+447700900333", postcode: "SE15", city: "Leeds" });
    // Their postcode looked up at once, not left for the next Luma import.
    const [looked] = await query<{ postcode: string }>("SELECT postcode FROM postcode_places WHERE postcode = 'SE15'");
    expect(looked).toEqual({ postcode: "SE15" });

    const [entry] = await query<{ created_at: Date; city: string | null; form: string }>(
      "SELECT created_at, city, form FROM form_entries WHERE email = 'new@example.com'",
    );
    // Their town is kept with their postcode, which places them first.
    expect(entry).toMatchObject({ city: "Leeds", form: "paper-signup" });
    // Midday in London on the date on the forms, in summer time.
    expect(entry.created_at.toISOString()).toBe("2026-10-10T11:00:00.000Z");

    const [line] = await query<{ detail: string; href: string; luma: object; title: string }>(
      `SELECT a.detail, a.href, a.luma, a.title FROM supporter_activity_form a
       JOIN form_entries f ON f.id = a.source_id WHERE f.email = 'new@example.com'`,
    );
    expect(line).toEqual({
      detail: "Camden",
      href: `/staff/supporters/import-sign-ups/previous/${id}`,
      luma: [{ eventId: EVENT, event: `The ${EVENT}`, status: "added" }],
      title: "paper-signup",
    });

    const [permission] = await query<{ send: string; source: string }>(
      "SELECT send, source FROM contact_permission('newsletter', 'text', '+447700900333')",
    );
    expect(permission).toEqual({ send: "yes", source: "paper-signup" });

    const [logged] = await query<{ details: object }>("SELECT details FROM audit_log WHERE action = 'import sign-ups'");
    expect(logged.details).toEqual({ uploadId: id, imported: 4, heldBack: 1 });

    const [listed] = await query("SELECT id FROM supporters_list WHERE name = 'New Person'");
    expect(listed).toBeTruthy();
  });

  it("does nothing the second time, unless Luma hadn't taken them, and takes a later date as new forms", async () => {
    await event(EVENT);
    const upload = input("Name,Email,March\nJo,jo@example.com,Y", { eventId: EVENT, eventColumn: "March" });
    server.use(http.post(ADD, () => new HttpResponse("down", { status: 500 })));
    const first = await imported(upload);
    expect((await getSignupUpload(first))!.people[0]).toMatchObject({ newEntry: true, luma: "failed" });

    // Luma failed, so it's still to register, on the entry there already, which is now this upload's.
    const retry = await planOf(upload);
    expect(retry.rows[0]).toMatchObject({ pile: "register", newEntry: false });
    server.use(http.post(ADD, () => HttpResponse.json({ skipped: [] })));
    const second = await imported(upload);
    expect((await getSignupUpload(second))!.people[0]).toMatchObject({ newEntry: false, luma: "added" });
    expect((await getSignupUpload(second))!.imported).toBe(0);
    expect((await getSignupUpload(first))!.people).toEqual([]);

    const again = await planOf(upload);
    expect(again.rows[0]).toMatchObject({ pile: "done", newEntry: false });
    const later = await planOf({ ...upload, signedOn: "2026-10-11" });
    expect(later.rows[0]).toMatchObject({ pile: "going", newEntry: true });
  });

  it("dates an entry midday in the organisation's zone, and finds one of that day however its time was kept", async () => {
    await inOrganisation(ALLIANCE_ORGANISATION, async () => {
      await imported(input("Email\njo@example.com"));
      const [entry] = await query<{ at: Date }>(
        "SELECT created_at AS at FROM form_entries WHERE email = 'jo@example.com'",
      );
      // Midday in Pacific time, in summer time.
      expect(entry.at.toISOString()).toBe("2026-10-10T19:00:00.000Z");
    });
    // An entry kept at midday UTC, as PauseAI UK's older ones are, is of the same day's forms.
    await addRow("form_entries", {
      form: "paper-signup",
      created_at: "2026-10-10T12:00:00Z",
      email: "sam@example.com",
      contact_consent: true,
    });
    expect(piles(await planOf(input("Email\nsam@example.com")))).toEqual(["done"]);
  });

  it("registers the same forms for another event, keeping what Luma said for each, with the postcode where it's asked", async () => {
    await event(EVENT);
    await event("evt-social", "2099-12-01T12:00:00Z");
    const sent: unknown[] = [];
    server.use(
      http.get("https://public-api.luma.com/v1/events/get", ({ request }) =>
        HttpResponse.json(
          new URL(request.url).searchParams.get("event_id") === "evt-social"
            ? { require_approval: true, hosts: [], registration_questions: [{ id: "q-postcode", label: "Postcode" }] }
            : { require_approval: false, hosts: [], registration_questions: [] },
        ),
      ),
      http.post(ADD, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ skipped: [] });
      }),
    );
    const upload = input("Name,Email,Postcode,Going\nJo,jo@example.com,se15,Y", {
      eventId: EVENT,
      eventColumn: "Going",
    });
    await imported(upload);
    expect((await planOf({ ...upload, eventId: "evt-social" })).rows[0]).toMatchObject({
      pile: "register",
      newEntry: false,
    });
    await imported({ ...upload, eventId: "evt-social" });
    expect(sent).toEqual([
      { event_id: EVENT, guests: [{ email: "jo@example.com", name: "Jo" }] },
      {
        event_id: "evt-social",
        guests: [
          { email: "jo@example.com", name: "Jo", registration_answers: [{ question_id: "q-postcode", value: "SE15" }] },
        ],
        approval_status: "pending_approval",
      },
    ]);
    expect(await query("SELECT event_id, status FROM form_entry_luma ORDER BY event_id")).toEqual([
      { event_id: EVENT, status: "added" },
      { event_id: "evt-social", status: "added" },
    ]);
    // Uploaded again for either, there's nothing left to do.
    expect((await planOf(upload)).rows[0]).toMatchObject({ pile: "done" });
    expect((await planOf({ ...upload, eventId: "evt-social" })).rows[0]).toMatchObject({ pile: "done" });
  });

  it("emails each new entry with “No bulk emails” how to lift it, once, and marks one with “Do not email”", async () => {
    const sent = await notifications();
    await civicrmHolds();
    const upload = input("Name,Email\nNi,nb@example.com\nDee,dne@example.com\nJo,jo@example.com");
    expect((await planOf(upload)).rows.map((row) => row.notice)).toEqual(["bulk", "no-email", null]);
    await imported(upload);
    expect(sent).toEqual([
      expect.objectContaining({
        To: "nb@example.com",
        Subject: emailSettingsCopy.bulkNotice.subject("PauseAI UK"),
        TextBody: expect.stringContaining(emailSettingsCopy.bulkNotice.paper("Flyering", "10 October 2026")),
      }),
    ]);
    // Imported again, there's nothing new, so nothing to tell.
    expect((await planOf(upload)).rows.map((row) => row.notice)).toEqual([null, null, null]);
    await imported(upload);
    expect(sent).toHaveLength(1);
    // Another sheet from a later day: new entries, but nb@ had a notice within thirty days, so none now.
    const later = { ...upload, signedOn: "2026-10-12" };
    expect((await planOf(later)).rows.map((row) => row.notice)).toEqual([null, "no-email", null]);
  });

  it("does no more than say so when things changed since the preview", async () => {
    await event(EVENT);
    const upload = input("Name,Email,March\nJo,jo@example.com,Y", { eventId: EVENT, eventColumn: "March" });
    const { signature } = await planOf(upload);
    // Jo registers on Luma.
    await lumaImport([{ email: "jo@example.com" }]);
    const finished = await finishSignupUpload(upload, signature, BY);
    expect(finished).toMatchObject({ changed: { rows: [{ pile: "going" }] } });
    expect(await query("SELECT id FROM form_entries")).toEqual([]);
  });

  it("says Luma's being read after registering someone, where a run can start, till the event's guests are read", async () => {
    vi.stubEnv("CRON_SECRET", "secret");
    vi.stubEnv("SITE_ORIGIN", "");
    await event(EVENT);
    server.use(http.post(ADD, () => HttpResponse.json({ skipped: [] })));
    const registered = await imported(
      input("Name,Email,March\nJo,jo@example.com,Y", { eventId: EVENT, eventColumn: "March" }),
    );
    expect((await getSignupUpload(registered))!.lumaReading).toBe(true);
    const none = await imported(input("Name,Email\nAl,al@example.com"));
    expect((await getSignupUpload(none))!.lumaReading).toBe(false);
    vi.stubEnv("DEPLOY_CONTEXT", "local");
    expect((await getSignupUpload(registered))!.lumaReading).toBe(false);
    vi.stubEnv("DEPLOY_CONTEXT", "deploy-preview");
    await query("UPDATE luma_events SET guests_synced_at = now() + interval '1 minute'");
    expect((await getSignupUpload(registered))!.lumaReading).toBe(false);
  });

  it("records Luma's answer for no one when no one's registering", async () => {
    const id = await imported(input("Name,Email\nJo,jo@example.com"));
    expect((await getSignupUpload(id))!.people[0]).toMatchObject({ newEntry: true, luma: null });
    expect((await getSignupUpload(id))!.eventName).toBeNull();
  });

  it("lists the newest first, and has no upload for an unknown ID", async () => {
    const first = await imported(input("Name,Email\nA,a@example.com"));
    const second = await imported(input("Name,Email\nB,b@example.com", { filename: "two.csv", note: "Two" }));
    expect((await listSignupUploads()).map((upload) => upload.id)).toEqual([second, first]);
    expect(await getSignupUpload(0)).toBeUndefined();
  });

  it("loses a person on erasure, keeping the upload's counts", async () => {
    const id = await imported(input("Name,Email\nJo,jo@example.com"));
    const { supporterId } = (await getSignupUpload(id))!.people[0];
    await eraseSupporter(supporterId!, "REQ-1", BY);
    const upload = (await getSignupUpload(id))!;
    expect(upload.people).toEqual([]);
    expect(upload.imported).toBe(1);
  });
});

/** A WhatsApp group's upload of `csv`, with the group's name. */
const group = (csv: string, more: Partial<SignupUploadInput> = {}): SignupUploadInput =>
  input(csv, { kind: "whatsapp", filename: "oxford.csv", signedOn: "2026-11-16", note: "Oxford", ...more });

/** Where a town is, as postcodes.io would have said, so nothing's looked up. */
async function place(name: string) {
  await addRow("named_places", {
    name,
    latitude: 51.75,
    longitude: -1.25,
    place: sql(`initcap('${name}')`),
    region: "England",
  });
}

describeWithDatabase("a bulk upload", () => {
  useTestDatabase();

  beforeEach(() => vi.stubEnv("LUMA_API_KEY", "key"));
  afterEach(() => vi.unstubAllEnvs());

  /** A bulk upload of `csv`, with no event. */
  const bulk = (csv: string, more: Partial<SignupUploadInput> = {}) =>
    input(csv, { kind: "bulk", filename: "list.csv", note: "Sign-ups from pauseai.info", ...more });

  it("is offered beside the others at PauseAI UK, and beside paper forms at March to Freeze AI, which is refused a WhatsApp group", async () => {
    expect(await signupKinds()).toEqual(["paper", "whatsapp", "bulk"]);
    await inOrganisation(ALLIANCE_ORGANISATION, async () => {
      expect(await signupKinds()).toEqual(["paper", "bulk"]);
      const group = input("Phone\n+14155550142", { kind: "whatsapp", filename: "group.csv", note: "A group" });
      expect(await planSignupUpload(group)).toEqual({ ok: false, reason: "bad-choice" });
      expect((await planOf(input("Email\njo@example.com"))).rows).toHaveLength(1);
      expect((await planOf(bulk("Email\njo@example.com"))).rows).toHaveLength(1);
    });
  });

  it("imports each as a yes to email, without their number, with its description in their history, and a ZIP code at March to Freeze AI", async () => {
    await inOrganisation(ALLIANCE_ORGANISATION, async () => {
      const id = await imported(
        bulk("Email,Name,Phone,ZIP,Place,State\nsam@example.com,Sam Jones,(415) 555-0123,02139,Lexington,Kentucky"),
      );
      const upload = (await getSignupUpload(id))!;
      expect(upload).toMatchObject({ kind: "bulk", note: "Sign-ups from pauseai.info", imported: 1 });
      expect(upload.people.map((p) => [p.name, p.email, p.phone, p.postcode, p.city])).toEqual([
        ["Sam Jones", "sam@example.com", null, "02139", "Lexington, Kentucky"],
      ]);
      const [email] = await query<{ send: string; source: string }>(
        "SELECT send, source FROM contact_permission('newsletter', 'email', 'sam@example.com')",
      );
      expect(email).toEqual({ send: "yes", source: "bulk-upload" });
      const [line] = await query<{ title: string; detail: string }>(
        "SELECT title, detail FROM supporter_activity_form WHERE source_id = $1",
        [upload.people[0].entryId],
      );
      expect(line).toEqual({ title: "bulk-upload", detail: "Sign-ups from pauseai.info" });
    });
    // PauseAI UK has none of it.
    expect(await listSignupUploads()).toEqual([]);
  });

  it("takes someone already in from a bulk upload as already imported, whatever its date, and a paper form's as new", async () => {
    await imported(bulk("Email\njo@example.com\nsam@example.com"));
    await imported(input("Email\nkim@example.com"));
    const longer = await planOf(
      bulk("Email\njo@example.com\nsam@example.com\nkim@example.com\nali@example.com", { signedOn: "2026-12-01" }),
    );
    expect(longer.rows.map((row) => [row.email, row.pile, row.newEntry])).toEqual([
      ["jo@example.com", "done", false],
      ["sam@example.com", "done", false],
      ["kim@example.com", "none", true],
      ["ali@example.com", "none", true],
    ]);
  });

  it("refuses an event, as only paper forms sign anyone up for one", async () => {
    await event(EVENT);
    expect(
      await planSignupUpload(bulk("Email,March\njo@example.com,Y", { eventId: EVENT, eventColumn: "March" })),
    ).toEqual({ ok: false, reason: "bad-choice" });
  });

  it("lets any unsubscribe from Updates by email win, however much older than the list, where a paper form's yes beats an older one", async () => {
    for (const address of ["jo@example.com", "kim@example.com"]) {
      await addRow("opt_outs", {
        address,
        way: "email",
        list: "newsletter",
        source: "preferences",
        source_ref: address,
        unsubscribed_at: "2026-01-01T00:00:00Z",
      });
    }
    await imported(bulk("Email\njo@example.com"));
    await imported(input("Email\nkim@example.com"));
    const send = async (address: string) =>
      (await query<{ send: string }>("SELECT send FROM contact_permission('newsletter', 'email', $1)", [address]))[0]
        .send;
    expect(await send("jo@example.com")).toBe("no");
    expect(await send("kim@example.com")).toBe("yes");
  });

  it("emails nobody with “No bulk emails”, and still marks one with “Do not email”", async () => {
    const sent = await notifications();
    await civicrmHolds();
    const upload = bulk("Email\nnb@example.com\ndne@example.com\njo@example.com");
    expect((await planOf(upload)).rows.map((row) => row.notice)).toEqual([null, "no-email", null]);
    await imported(upload);
    expect(sent).toEqual([]);
  });

  it("holds back the email of someone erased who never unsubscribed, whatever its case and spaces", async () => {
    const id = await imported(bulk("Email\njo@example.com"));
    await eraseSupporter((await getSignupUpload(id))!.people[0].supporterId!, "REQ-1", BY);
    const again = bulk("Email\n  Jo@Example.COM \nsam@example.com", { filename: "longer.csv" });
    expect((await planOf(again)).rows.map((row) => [row.pile, row.problem])).toEqual([
      ["held", { kind: "erased-email" }],
      ["none", null],
    ]);
    const upload = (await getSignupUpload(await imported(again)))!;
    expect(upload).toMatchObject({ imported: 1, heldBack: 1 });
    expect(upload.people.map((person) => person.email)).toEqual(["sam@example.com"]);
  });

  it("lets someone erased come back on a paper form, which they filled in again on purpose", async () => {
    const id = await imported(bulk("Email\njo@example.com"));
    await eraseSupporter((await getSignupUpload(id))!.people[0].supporterId!, "REQ-1", BY);
    expect(piles(await planOf(input("Email\njo@example.com")))).toEqual(["none"]);
  });
});

describeWithDatabase("uploading a WhatsApp group", () => {
  useTestDatabase();

  it("refuses an event for a group", async () => {
    await event(EVENT);
    const refused = { ok: false, reason: "bad-choice" };
    expect(await planSignupUpload(group("Phone\n07700900123", { eventId: EVENT, eventColumn: "Phone" }))).toEqual(
      refused,
    );
  });

  it("holds back a number that's missing, bad, repeated or forgotten, and knows one we hold", async () => {
    await lumaImport([{ email: "luma@example.com", phone: "+33612345678" }]);
    await addRow("whatsapp_erased", { number_hash: sql("whatsapp_number_hash('+447700900999')") });
    const plan = await planOf(
      group(`Name,Phone,Email
Jane 🌻,‪+44 7700 900123‬,ignored@example.com
,+33612345678,
No number,,
Words,call me,
Local,612345678,
Short,946 0000,
Twice,07700 900555,
Again,+447700900555,
Gone,07700900999,
${"x".repeat(101)},07700900444,`),
    );
    expect(
      plan.rows.map((row) => [row.name.slice(0, 10), row.phone, row.pile, row.problem?.kind ?? row.known]),
    ).toEqual([
      ["Jane 🌻", "+447700900123", "none", null],
      ["", "+33612345678", "none", "mobile"],
      ["No number", null, "held", "no-phone"],
      ["Words", null, "held", "bad-phone"],
      ["Local", null, "held", "bad-phone"],
      ["Short", null, "held", "bad-phone"],
      ["Twice", "+447700900555", "held", "same-phone"],
      ["Again", "+447700900555", "held", "same-phone"],
      ["Gone", "+447700900999", "held", "erased"],
      ["xxxxxxxxxx", "+447700900444", "held", "long-name"],
    ]);
    expect(plan.rows.every((row) => row.email === "" && !row.going && row.notice === null)).toBe(true);
  });

  it("imports each number as a supporter, linked to whoever gave it, with a yes to newsletter texts", async () => {
    await place("oxford");
    await lumaImport([{ email: "luma@example.com", name: "Marie Dupont", phone: "+33612345678" }]);
    const [{ id: lumaSupporter }] = await query<{ id: number }>("SELECT id::int AS id FROM supporters");
    const id = await imported(
      group("Name,Phone,Town\nJane 🌻,07700 900123, Oxford \nMarie,+33 6 12 34 56 78\n,07700 900456\nBad,", {
        note: " Oxford ",
      }),
    );
    const upload = (await getSignupUpload(id))!;
    expect(upload).toMatchObject({ kind: "whatsapp", note: "Oxford", imported: 3, heldBack: 1 });
    expect(upload.people.map((p) => [p.name, p.email, p.phone, p.city, p.known, p.newEntry])).toEqual([
      ["Jane 🌻", null, "+447700900123", "Oxford", null, true],
      ["Marie", null, "+33612345678", null, "mobile", true],
      ["", null, "+447700900456", null, null, true],
    ]);
    // Marie joins the Luma guest who gave her number, abroad as it is, and keeps her Luma name.
    expect(upload.people[1].supporterId).toBe(lumaSupporter);
    const [marie] = await query<{ name: string; emails: string[]; sources: string[] }>(
      "SELECT name, emails, sources FROM supporters_summary WHERE id = $1",
      [lumaSupporter],
    );
    expect(marie).toEqual({
      name: "Marie Dupont",
      emails: ["luma@example.com"],
      sources: ["luma", "whatsapp-community"],
    });
    // Jane is known by her number alone: no email, her profile name, and Oxford, the town on her row.
    const [jane] = await query<{
      name: string;
      emails: string[] | null;
      email: string | null;
      basis: string;
      place: string;
    }>("SELECT name, emails, email, basis, place FROM supporters_listed WHERE id = $1", [upload.people[0].supporterId]);
    expect(jane).toEqual({ name: "Jane 🌻", emails: null, email: null, basis: "city", place: "Oxford" });
    const [nameless] = await query<{ name: string | null }>("SELECT name FROM supporters_summary WHERE id = $1", [
      upload.people[2].supporterId,
    ]);
    expect(nameless.name).toBeNull();

    const [permission] = await query<{ send: string; reason: string; source: string }>(
      "SELECT send, reason, source FROM contact_permission('newsletter', 'text', '+447700900123')",
    );
    expect(permission).toEqual({ send: "yes", reason: "asked", source: "whatsapp-community" });
    const [line] = await query<{ kind: string; detail: string; href: string }>(
      `SELECT a.kind, a.detail, a.href FROM supporter_activity_form a JOIN form_entries f ON f.id = a.source_id
       WHERE f.phone = '+447700900123'`,
    );
    expect(line).toEqual({
      kind: "whatsapp-joined",
      detail: "Oxford",
      href: `/staff/supporters/import-sign-ups/previous/${id}`,
    });
  });

  it("lets any opt-out of newsletter texts win, whenever it was", async () => {
    await addRow("opt_outs", {
      address: "+447700900123",
      way: "text",
      list: "newsletter",
      source: "whatsapp",
      source_ref: "stop-1",
      unsubscribed_at: "2026-01-01T00:00:00Z",
    });
    await imported(group("Phone\n07700900123"));
    const [permission] = await query<{ send: string; reason: string }>(
      "SELECT send, reason FROM contact_permission('newsletter', 'text', '+447700900123')",
    );
    expect(permission).toEqual({ send: "no", reason: "unsubscribed" });
  });

  it("enters a number once a group, by its name, and again for another group", async () => {
    await imported(group("Phone\n07700900123", { note: "Oxford" }));
    expect(piles(await planOf(group("Phone\n+447700900123", { note: " oxford " })))).toEqual(["done"]);
    const plan = await planOf(group("Phone\n07700900123", { note: "Whole community" }));
    expect(plan.rows.map((row) => [row.pile, row.known])).toEqual([["none", "mobile"]]);
    await imported(group("Phone\n07700900123", { note: "Whole community" }));
    const [{ supporters }] = await query<{ supporters: number }>("SELECT count(*)::int AS supporters FROM supporters");
    expect(supporters).toBe(1);
  });

  it("merges a WhatsApp number abroad with a later Luma guest's, as two forms' numbers abroad are", async () => {
    await imported(group("Phone\n+33612345678"));
    await lumaImport([{ email: "later@example.com", phone: "+33612345678" }]);
    await addRows(
      "form_entries",
      { name: "A", email: "a@example.com", phone: "+12025550100" },
      { name: "B", email: "b@example.com", phone: "+12025550100" },
    );
    await linkSupporters();
    const [{ supporters }] = await query<{ supporters: number }>("SELECT count(*)::int AS supporters FROM supporters");
    expect(supporters).toBe(2);
  });

  it("keeps an erased supporter's numbers hashed, which the next upload holds back", async () => {
    const id = await imported(group("Phone\n07700900123"));
    await eraseSupporter((await getSignupUpload(id))!.people[0].supporterId!, "REQ-1", BY);
    expect(piles(await planOf(group("Phone\n+44 7700 900123", { note: "Another" })))).toEqual(["held"]);
  });
});
