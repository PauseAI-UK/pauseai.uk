import { afterEach, expect, it, vi } from "vitest";
import { query, queryAsOwner, transaction } from "@/lib/server/db.server";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { WITH_BROADCASTS } from "@/tests/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";
import { migrate } from "@/scripts/db-migrate.mjs";
import { sql } from "@/tests/build";
import {
  addRow,
  addRows,
  addTestContact,
  addTestLetter,
  addTestMp,
  addTestPolitician,
  describeWithDatabase,
  importFromLuma,
  MAKES_DATABASES,
  type TestContactDetails,
  useDatabaseUpTo,
  useTestDatabase,
} from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import { flowLuma, giveLuma, type FlowLumaEvent, type FlowLumaGuest } from "@/lib/server/fixtures/flow-luma";
import type { SupporterFilter } from "./supporters";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { refreshSupportersList } from "./facts.server";
import { getSupporter, linkSupporters, listSupporters, supporterChoices } from "./records.server";

/**
 * A Luma user, with a registration for `event` if given, in London, written
 * as the import writes them, for a test of linking itself, which the import
 * does in the same run. With `cityColumn`, the event's city is the column it
 * was before migration 0186 made it Luma's location's.
 */
async function lumaUser(id: string, email: string, name: string, event?: string, more: Record<string, unknown> = {}) {
  await query("INSERT INTO luma_people (user_id, email, name, contact_since) VALUES ($1, $2, $3, $4)", [
    id,
    email,
    name,
    more.contactSince ?? null,
  ]);
  if (event) {
    const [column, london] = more.cityColumn ? ["city", "'London'"] : ["location", `'{"city": "London"}'`];
    await query(
      `INSERT INTO luma_events (id, name, url, start_at, access, ${column}, latitude, longitude)
       VALUES ($1, $1, $1, '2026-10-01T18:00:00Z', 'manage', ${london}, 51.5, -0.1) ON CONFLICT DO NOTHING`,
      [event],
    );
    await query(
      `INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at, phone, postcode)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        `gst-${id}-${event}`,
        event,
        id,
        more.status ?? "approved",
        more.registeredAt ?? "2026-09-20T10:00:00Z",
        more.phone ?? null,
        more.postcode ?? null,
      ],
    );
  }
}

/** Someone on Luma: a contact of the calendar since `contactSince`, if given, and a guest of `event`, if given. */
type OnLuma = {
  user: string;
  email: string;
  name: string;
  event?: string;
  contactSince?: string;
  registeredAt?: string;
  status?: FlowLumaGuest["approval_status"];
  phone?: string;
  postcode?: string;
};

/** An event in London, its link its ID, with `guests`. */
const londonEvent = (id: string, guests: FlowLumaGuest[]) =>
  lumaEvent(
    id,
    id,
    "2026-10-01T18:00:00Z",
    { city: "London" },
    {
      url: `https://luma.com/${id}`,
      coordinate: { latitude: 51.5, longitude: -0.1 },
      guests,
    },
  );

/**
 * Imports from Luma `people`, each event they're a guest of in London, and
 * any more `events`, which links each to a supporter.
 */
async function importPeople(people: OnLuma[], events: FlowLumaEvent[] = []) {
  vi.stubEnv("LUMA_API_KEY", "key");
  const guest = ({ user, email, name, event, registeredAt, status, phone, postcode }: OnLuma): FlowLumaGuest => ({
    ...lumaGuest(event!, { name, email, user }, registeredAt ?? "2026-09-20T10:00:00Z"),
    approval_status: status ?? "approved",
    ...(phone && { phone_number: phone }),
    ...(postcode && { registration_answers: [{ label: "What's your postcode?", value: postcode }] }),
  });
  const ids = [...new Set(people.flatMap(({ event }) => event ?? []))];
  await importFromLuma({
    events: [...ids.map((id) => londonEvent(id, people.filter(({ event }) => event === id).map(guest))), ...events],
    contacts: people.flatMap(({ user, email, name, contactSince }) =>
      contactSince ? [{ id: user, user_id: user, email, name, created_at: contactSince }] : [],
    ),
  });
}

async function letter(email: string, name: string, mp: number, more: Record<string, unknown> = {}): Promise<number> {
  return addTestLetter({
    politicianId: mp,
    senderName: name,
    senderEmail: email,
    senderPostcode: (more.postcode as string | undefined) ?? "ZZ9 9ZZ",
    contactConsent: true,
    postmarkMailbox: `h-${email}-${Math.random()}`,
    createdAt: (more.createdAt as string | undefined) ?? "2026-10-05T09:00:00Z",
    repliedAt: (more.repliedAt as string | undefined) ?? null,
  });
}

/** Each link, with the letter its form entry sent, if it sent one. */
const links = () =>
  query<{ supporter_id: number; luma_user_id: string | null; letter_id: number | null; matched_value: string }>(
    `SELECT k.supporter_id::int AS supporter_id, k.luma_user_id, s.id::int AS letter_id, k.matched_value
     FROM supporter_links k LEFT JOIN letters_from_supporters s ON s.entry_id = k.form_entry_id ORDER BY k.id`,
  );

describeWithDatabase("linkSupporters", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  it("makes one supporter per email across the sources, links every record, and does nothing the second time", async () => {
    const mp = await addTestMp();
    await lumaUser("usr-1", "jane@example.com", "Jane", "evt-1");
    await lumaUser("usr-2", "jane+luma@example.com", "Jane L");
    await lumaUser("usr-3", "", "Nobody");
    const janes = await letter(" Jane@Example.com ", "Jane Smith", mp);
    const sams = await letter("sam@example.com", "Sam", mp);

    expect(await linkSupporters()).toEqual({ supportersAdded: 3, linked: 4 });
    const rows = await links();
    const byValue = (value: string) => rows.filter((r) => r.matched_value === value).map((r) => r.supporter_id);
    expect(new Set(byValue("jane@example.com")).size).toBe(1);
    expect(rows.find((r) => r.luma_user_id === "usr-1")!.supporter_id).toBe(
      rows.find((r) => r.letter_id === janes)!.supporter_id,
    );
    expect(byValue("jane+luma@example.com")).not.toContain(byValue("jane@example.com")[0]);
    expect(rows.find((r) => r.letter_id === sams)).toBeDefined();
    expect(rows.find((r) => r.luma_user_id === "usr-3")).toBeUndefined();
    expect(await query("SELECT count(*)::int AS n FROM supporters")).toEqual([{ n: 3 }]);
    // Each is first seen by their earliest record; Jane L by none, with neither a contact date nor a registration.
    // Each supporter's records grouped once, as refreshSupporterFacts() does for everyone, which is priced under JIT's threshold.
    expect(
      await query(
        `SELECT s.first_seen_at AS at FROM supporters s
         LEFT JOIN (SELECT supporter_id, min(seen_at) AS first_seen_at FROM supporter_identity GROUP BY supporter_id) f
           ON f.supporter_id = s.id
         WHERE s.first_seen_at IS DISTINCT FROM f.first_seen_at`,
      ),
    ).toEqual([]);
    expect(await query("SELECT count(first_seen_at)::int AS n FROM supporters")).toEqual([{ n: 2 }]);

    expect(await linkSupporters()).toEqual({ supportersAdded: 0, linked: 0 });
    expect(await links()).toEqual(rows);
  });

  it("links a new record on a known email to that supporter, inside a given transaction", async () => {
    const mp = await addTestMp();
    await lumaUser("usr-1", "jane@example.com", "Jane");
    await linkSupporters();
    const [{ supporter_id }] = await links();
    const second = await letter("jane@example.com", "Jane", mp);
    await lumaUser("usr-4", "jane@example.com", "Jane again");
    expect(await transaction((db) => linkSupporters(db))).toEqual({ supportersAdded: 0, linked: 2 });
    expect((await links()).map((r) => r.supporter_id)).toEqual([supporter_id, supporter_id, supporter_id]);
    expect((await links()).find((r) => r.letter_id === second)).toBeDefined();
  });

  it("merges supporters who gave the same phone number into the older, whose ID still finds them", async () => {
    await lumaUser("usr-1", "jane@example.com", "Jane", "evt-1", { phone: "+447700900001" });
    await lumaUser("usr-2", "home@example.com", "Home", "evt-1", { phone: "+441614960000" });
    await linkSupporters();
    const [jane, home] = await Promise.all(["jane@example.com", "home@example.com"].map(supporterWith));
    // A second address for Jane, with her number, and a member with that address and a second number of hers,
    // which a third address gave too: a chain, all Jane. Someone with a number of their own is someone else.
    await lumaUser("usr-3", "jane.work@example.com", "Jane W", "evt-1", { phone: "+447700900001" });
    await member("jane.work@example.com", "2026-09-01", { phone: "+447700900002" });
    await lumaUser("usr-4", "jane.other@example.com", "Jane O", "evt-1", { phone: "+447700900002" });
    await lumaUser("usr-5", "flatmate@example.com", "Flatmate", "evt-1", { phone: "+441614960001" });
    // The list as the hourly refresh left it, before they're linked.
    await refreshSupportersList();
    expect(await transaction((db) => linkSupporters(db))).toEqual({ supportersAdded: 1, linked: 4 });
    expect(await supporterWith("jane.work@example.com")).toBe(jane);
    expect(await supporterWith("jane.other@example.com")).toBe(jane);
    expect(await supporterWith("flatmate@example.com")).not.toBe(home);
    expect(await query("SELECT count(*)::int AS n FROM supporters")).toEqual([{ n: 3 }]);
    const merges = await query<{ from_id: number; into_id: number }>(
      "SELECT from_id::int AS from_id, into_id::int AS into_id FROM supporter_merges ORDER BY from_id",
    );
    expect(merges.map((m) => m.into_id)).toEqual([jane, jane]);
    // The list has them as one, now; a merged ID's page is Jane's, with every address.
    const listed = await listSupporters({ sort: "name", dir: "asc", page: 1 });
    expect(listed.supporters.map((s) => s.name)).toEqual(["Flatmate", "Home", "Jane"]);
    const page = (await getSupporter(merges[0].from_id))!;
    expect(page.summary.id).toBe(jane);
    expect(page.summary.emails.toSorted()).toEqual([
      "jane.other@example.com",
      "jane.work@example.com",
      "jane@example.com",
    ]);
    expect(await linkSupporters()).toEqual({ supportersAdded: 0, linked: 0 });
  });

  it("moves a merged supporter's messages to the older, and keeps only that one was sent where both had one", async () => {
    await lumaUser("usr-1", "jane@example.com", "Jane", "evt-1", { phone: "+447700900001" });
    await linkSupporters();
    await lumaUser("usr-2", "jo@example.com", "Jo", "evt-1");
    await linkSupporters();
    const [jane, other] = await Promise.all(["jane@example.com", "jo@example.com"].map(supporterWith));
    const sentMailing = {
      topic: "events",
      filter: {},
      body: {},
      created_by: "jo@pauseai.uk",
      sent_from: "jo@pauseai.uk",
      from_name: "PauseAI UK",
      due_at: sql("now()"),
      state: "sent",
    };
    const [both, one] = await addRows("mailings", { ...sentMailing, title: "Both" }, { ...sentMailing, title: "One" });
    await addRows(
      "broadcast_messages",
      { mailing_id: both.id, supporter_id: jane, address: "jane@example.com", merge_values: {} },
      { mailing_id: both.id, supporter_id: other, address: "jo@example.com", merge_values: {} },
      { mailing_id: one.id, supporter_id: other, address: "jo@example.com", merge_values: {} },
    );
    // Jo gives Jane's number: only a pass over everyone's numbers finds it, as Jo was linked before.
    await query("UPDATE luma_guests SET phone = '+447700900001' WHERE user_id = 'usr-2'");
    expect(await linkSupporters()).toEqual({ supportersAdded: 0, linked: 0 });
    expect(await supporterWith("jo@example.com")).toBe(other);
    await linkSupporters(undefined, true);
    expect(await supporterWith("jo@example.com")).toBe(jane);
    expect(
      await query(
        `SELECT m.title, s.supporter_id::int AS supporter, s.address FROM broadcast_messages s
         JOIN mailings m ON m.id = s.mailing_id ORDER BY s.id`,
      ),
    ).toEqual([
      { title: "Both", supporter: jane, address: "jane@example.com" },
      { title: "Both", supporter: null, address: null },
      { title: "One", supporter: jane, address: "jo@example.com" },
    ]);
  });

  it("gives the views each supporter's name, emails, contact details, activity and opt-outs in their history", async () => {
    const mp = await addTestMp();
    await letter("jane@example.com", "Jane Smith", mp, {
      postcode: "SW1A 1AA",
      createdAt: "2026-10-05T09:00:00Z",
      repliedAt: "2026-10-06T09:00:00Z",
    });
    await importPeople([
      {
        user: "usr-1",
        email: "jane@example.com",
        name: "Jane L",
        event: "evt-1",
        contactSince: "2026-08-01T00:00:00Z",
        phone: "+447700900001",
        postcode: "M1 1AE",
      },
      {
        user: "usr-1b",
        email: "jane@example.com",
        name: "Jane Declined",
        event: "evt-2",
        status: "declined",
        registeredAt: "2026-09-25T10:00:00Z",
      },
    ]);
    // After the import, as one after would close an opt-out of the calendar she's listed on (recordContactsPass).
    await addRows(
      "opt_outs",
      {
        address: "jane@example.com",
        list: "events",
        source: "luma-webhook",
        source_ref: "w1",
        unsubscribed_at: "2026-09-01T00:00:00Z",
        resubscribed_at: "2026-09-02T00:00:00Z",
      },
      {
        address: "jane@example.com",
        list: "events",
        source: "luma-webhook",
        source_ref: "w2",
        unsubscribed_at: "2026-10-07T00:00:00Z",
        resubscribed_at: null,
      },
    );

    const [summary] = await query("SELECT * FROM supporters_summary");
    expect(summary).toMatchObject({
      name: "Jane Smith",
      emails: ["jane@example.com"],
      phone: "+447700900001",
      postcode: "SW1A 1AA",
      sources: ["email-your-mp", "luma"],
      // A contact, but not now: her second opt-out is still open.
      luma_contact: false,
      first_seen_at: new Date("2026-08-01T00:00:00Z"),
      last_active_at: new Date("2026-10-07T00:00:00Z"),
      events: 1,
      letters: 1,
    });
    const activity = await query<{
      source: string;
      kind: string;
      title: string | null;
      detail: string | null;
      href: string | null;
      status: string | null;
    }>("SELECT source, kind, title, detail, href, status FROM supporter_activity ORDER BY at");
    expect(activity).toEqual([
      { source: "luma", kind: "luma-contact", title: null, detail: null, href: null, status: null },
      {
        source: "luma-webhook",
        kind: "opted-out",
        title: "events",
        detail: "jane@example.com",
        href: null,
        status: null,
      },
      {
        source: "luma-webhook",
        kind: "resubscribed",
        title: "events",
        detail: "jane@example.com",
        href: null,
        status: null,
      },
      {
        source: "luma",
        kind: "luma-registered",
        title: "evt-1",
        detail: "approved",
        href: "https://luma.com/evt-1",
        status: null,
      },
      {
        source: "luma",
        kind: "luma-registered",
        title: "evt-2",
        detail: "declined",
        href: "https://luma.com/evt-2",
        status: null,
      },
      {
        source: "email-your-mp",
        kind: "letter",
        title: "regulate-letter-pm",
        detail: "Testy McTestface MP",
        href: `/staff/politicians/people/${mp}`,
        status: "sent",
      },
      {
        source: "email-your-mp",
        kind: "letter-replied",
        title: "regulate-letter-pm",
        detail: "Testy McTestface MP",
        href: `/staff/politicians/people/${mp}`,
        status: null,
      },
      {
        source: "luma-webhook",
        kind: "opted-out",
        title: "events",
        detail: "jane@example.com",
        href: null,
        status: null,
      },
    ]);
    expect(await query("SELECT source, phone, postcode, latitude FROM supporter_contact ORDER BY at")).toEqual([
      { source: "luma", phone: "+447700900001", postcode: "M1 1AE", latitude: 51.5 },
      { source: "luma", phone: null, postcode: null, latitude: 51.5 },
      { source: "email-your-mp", phone: null, postcode: "SW1A 1AA", latitude: null },
    ]);
  });

  it("a supporter from a letter alone has no name until one is given, and a removed guest's event doesn't count", async () => {
    const mp = await addTestMp();
    await letter("sam@example.com", "", mp);
    await importPeople([{ user: "usr-5", email: "pat@example.com", name: "Pat", event: "evt-9" }]);
    await query("UPDATE luma_guests SET removed_at = now()");
    const rows = await query<{ name: string | null; events: number }>(
      "SELECT name, events FROM supporters_summary ORDER BY id",
    );
    expect(rows).toEqual([
      { name: null, events: 0 },
      { name: "Pat", events: 0 },
    ]);
  });
  it("counts the different events someone registered for, not declined, or hosted: one they did both for, once; and lists each hosted one, dated when they were added, else when it was made", async () => {
    const jane = { user: "usr-1", email: "jane@example.com", name: "Jane" };
    await importPeople(
      [{ ...jane, event: "evt-1" }],
      [
        lumaEvent("evt-2", "Hosted only", "2026-11-01T18:00:00Z", null),
        lumaEvent("evt-3", "Declined", "2026-11-02T18:00:00Z", null, {
          guests: [{ ...lumaGuest("evt-3", jane, new Date().toISOString()), approval_status: "declined" }],
        }),
        lumaEvent("evt-4", "Host added later", "2026-11-03T18:00:00Z", null),
      ],
    );
    // One the calendar had before the import copied when each was made.
    await query("UPDATE luma_events SET created_at = NULL WHERE id = 'evt-1'");
    // Hosts as the import's read of them writes them, which the fake Luma gives a test's own events none of.
    await addRows(
      "luma_event_hosts",
      { event_id: "evt-1", user_id: "usr-1", added_at: null },
      { event_id: "evt-2", user_id: "usr-1", added_at: null },
      { event_id: "evt-4", user_id: "usr-1", added_at: "2026-10-05T09:00:00Z" },
    );
    await linkSupporters();
    expect(await query("SELECT events FROM supporters_summary")).toEqual([{ events: 3 }]);
    // Newest first: by date, not title, as how titles sort depends on the database's collation.
    expect(await query("SELECT title, at FROM supporter_activity WHERE kind = 'luma-hosted' ORDER BY at DESC")).toEqual(
      [
        // Made before the import copied when: dated when it was first seen, today.
        { title: "evt-1", at: expect.any(Date) },
        { title: "Host added later", at: new Date("2026-10-05T09:00:00Z") },
        { title: "Hosted only", at: new Date("2026-09-01T10:00:00Z") },
      ],
    );
    // Their page has when each event starts.
    const { activity } = (await getSupporter(await supporterWith("jane@example.com")))!;
    expect(activity.find((a) => a.kind === "luma-hosted" && a.title === "Hosted only")).toMatchObject({
      eventAt: new Date("2026-11-01T18:00:00Z"),
      eventId: expect.any(String),
    });
    expect(activity.find((a) => a.kind === "luma-contact")?.eventAt ?? null).toBeNull();
  });

  it("lists two registrations at the same time in the same order every time, by their events' links", async () => {
    await importPeople(
      ["evt-m", "evt-z", "evt-a", "evt-q"].map((event) => ({
        user: "usr-1",
        email: "jane@example.com",
        name: "Jane",
        event,
      })),
    );
    const { activity } = (await getSupporter(await supporterWith("jane@example.com")))!;
    expect(activity.filter((a) => a.kind === "luma-registered").map((a) => a.title)).toEqual([
      "evt-a",
      "evt-m",
      "evt-q",
      "evt-z",
    ]);
  });
});

describeWithDatabase("listSupporters and getSupporter", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  async function people() {
    const mp = await addTestMp();
    await letter("pat@example.com", "Pat", mp, { createdAt: "2026-06-01T09:00:00Z" });
    await importPeople([
      {
        user: "usr-1",
        email: "jane@example.com",
        name: "Jane",
        event: "evt-1",
        contactSince: "2026-01-01T00:00:00Z",
        registeredAt: "2026-10-10T10:00:00Z",
        phone: "+447700900001",
        postcode: "M1 1AE",
      },
      {
        user: "usr-2",
        email: "sam@example.com",
        name: "Sam",
        event: "evt-1",
        registeredAt: "2025-01-10T10:00:00Z",
        contactSince: "2025-01-10T10:00:00Z",
      },
      { user: "usr-3", email: "old@example.com", name: "Old", event: "evt-1", registeredAt: "2024-01-10T10:00:00Z" },
    ]);
    // Sam was a contact, but unsubscribed, so isn't one now.
    await addRow("opt_outs", {
      address: "sam@example.com",
      list: "events",
      source: "luma-webhook",
      source_ref: "w1",
      unsubscribed_at: "2026-10-12T00:00:00Z",
    });
    // So Luma lists him as a contact no more.
    const luma = flowLuma();
    giveLuma({ ...luma, contacts: luma.contacts.filter((contact) => contact.user_id !== "usr-2") });
    // The list as the next refresh leaves it.
    await refreshSupportersList();
    return mp;
  }
  const names = async (filter: Partial<SupporterFilter>) =>
    (await listSupporters({ sort: "active", dir: "desc", page: 1, ...filter })).supporters.map((s) => s.name);

  it("finds those first seen, registered or unsubscribed in the last so many days", async () => {
    await people();
    vi.stubEnv("FIXTURE_NOW", "2026-10-15T00:00:00.000Z");
    expect(await names({ registeredDays: 7 })).toEqual(["Jane"]);
    expect(await names({ unsubscribedDays: 7 })).toEqual(["Sam"]);
    // Of the consent the Consent filter names: Sam stopped events by email, not the newsletter.
    expect(await names({ unsubscribedDays: 7, contact: [{ way: "email", topic: "events" }] })).toEqual(["Sam"]);
    expect(await names({ unsubscribedDays: 7, contact: [{ way: "email", topic: "newsletter" }] })).toEqual([]);
    expect(await names({ firstDays: 7 })).toEqual([]);
    vi.stubEnv("FIXTURE_NOW", "2026-06-02T00:00:00.000Z");
    expect(await names({ firstDays: 7 })).toEqual(["Pat"]);
    vi.unstubAllEnvs();
  });

  it("lists everyone at once, for a download or a broadcast, counting them as it reads them", async () => {
    await people();
    const all = await listSupporters({ sort: "name", dir: "asc", page: 1 }, null);
    expect(all.total).toBe(4);
    expect(all.supporters.map((s) => s.name)).toEqual(["Jane", "Old", "Pat", "Sam"]);
    // Each with the answers of their own addresses, and only theirs.
    const jane = all.supporters.find((s) => s.name === "Jane")!;
    expect(jane.permissions.map((p) => p.address)).toEqual(["jane@example.com", "+447700900001"]);
  });

  it("lists everyone newest activity first, with what's known of each, and pages", async () => {
    await people();
    const page = await listSupporters({ sort: "active", dir: "desc", page: 1 });
    expect(page.total).toBe(4);
    expect(page.pages).toBe(1);
    expect(page.supporters.map((s) => s.name)).toEqual(["Sam", "Jane", "Pat", "Old"]);
    expect(page.supporters[1]).toEqual({
      id: expect.any(Number),
      name: "Jane",
      emails: ["jane@example.com"],
      phones: ["+447700900001"],
      postcode: "M1 1AE",
      sources: ["luma"],
      lumaContact: true,
      firstSeenAt: new Date("2026-01-01T00:00:00Z"),
      lastActiveAt: new Date("2026-10-10T10:00:00Z"),
      events: 1,
      letters: 0,
      broadcasts: 0,
      notes: 0,
      member: false,
      // The import looked up her postcode.
      place: {
        name: "Manchester",
        basis: "postcode",
        given: "M1 1AE",
        region: "england",
        latitude: 53.4794,
        longitude: -2.2353,
      },
      permissions: [
        {
          topic: "events",
          way: "email",
          channel: "email",
          address: "jane@example.com",
          send: "yes",
          reason: "following",
          at: new Date("2026-01-01T00:00:00Z"),
          source: "luma",
        },
        {
          topic: "events",
          way: "text",
          channel: "phone",
          address: "+447700900001",
          send: "yes",
          reason: "following",
          at: new Date("2026-01-01T00:00:00Z"),
          source: "luma",
        },
      ],
    });
    // A page past the end has no one on it, but still says how many there are.
    expect(await listSupporters({ sort: "active", dir: "desc", page: 2 })).toEqual({
      supporters: [],
      total: 4,
      pages: 1,
    });
  });

  it("lists everyone as of the last refresh, and anyone added since as they are now", async () => {
    const mp = await people();
    await refreshSupportersList();
    // Renamed on Luma, as the import writes it, and someone new who wrote to their MP.
    await query("UPDATE luma_people SET name = 'Janet' WHERE user_id = 'usr-1'");
    await letter("lee@example.com", "Lee", mp, { createdAt: "2026-10-15T10:00:00Z" });
    await linkSupporters();
    const listed = await names({});
    expect(listed[0]).toBe("Lee");
    expect(listed).toContain("Jane");
    expect((await listSupporters({ sort: "active", dir: "desc", page: 1 })).total).toBe(5);
    // A supporter's own page is as they are now.
    const [{ id }] = await query<{ id: number }>(
      "SELECT supporter_id::int AS id FROM supporter_links WHERE luma_user_id = 'usr-1'",
    );
    expect((await getSupporter(id))!.summary.name).toBe("Janet");
    await refreshSupportersList();
    expect(await names({})).toContain("Janet");
  });

  it("shows an opt-out from the Luma calendar, and its end, at once, between refreshes", async () => {
    await people();
    await refreshSupportersList();
    const contacts = () => names({ activity: ["lumaContact"] });
    expect(await contacts()).toEqual(["Jane"]);
    await addRow("opt_outs", {
      address: "jane@example.com",
      list: "events",
      source: "luma-webhook",
      source_ref: "w2",
      unsubscribed_at: "2026-10-15T00:00:00Z",
    });
    expect(await contacts()).toEqual([]);
    expect(
      (await listSupporters({ sort: "active", dir: "desc", page: 1 })).supporters.find((s) => s.name === "Jane")!
        .lumaContact,
    ).toBe(false);
    await query("UPDATE opt_outs SET resubscribed_at = '2026-10-16T00:00:00Z' WHERE source_ref = 'w2'");
    expect(await contacts()).toEqual(["Jane"]);
    // Anything that stops every bulk email takes them off the calendar too: a spam complaint, or CiviCRM's flag.
    await addRow("opt_outs", {
      address: "jane@example.com",
      list: "bulk",
      source: "postmark-complaint",
      source_ref: "c1",
      unsubscribed_at: "2026-10-17T00:00:00Z",
    });
    expect(await contacts()).toEqual([]);
    await query("UPDATE opt_outs SET resubscribed_at = '2026-10-18T00:00:00Z' WHERE source_ref = 'c1'");
    expect(await contacts()).toEqual(["Jane"]);
    await addRow("civicrm_contacts", { contact_id: 77, email: "jane@example.com", no_bulk_email: true });
    expect(await contacts()).toEqual([]);
  });

  it("finds them by their proxy, its tag or the whole address, in any case", async () => {
    vi.stubEnv("LETTERS_INBOX", "letters@example.org");
    await people();
    await addRow("proxies", { tag: "jane.smith", supporter_email: "jane@example.com" });
    expect(await names({ search: "smith" })).toEqual(["Jane"]);
    expect(await names({ search: "Letters+Jane.Smith@example.org" })).toEqual(["Jane"]);
    expect(await names({ search: "letters+nobody@example.org" })).toEqual([]);
    vi.unstubAllEnvs();
  });

  it("filters by name, email or phone, activities, subscriptions, first sign-up and postcode, and sorts", async () => {
    await people();
    expect(await names({ search: "JANE" })).toEqual(["Jane"]);
    expect(await names({ search: "jáne 0900001" })).toEqual(["Jane"]);
    expect(await names({ search: "jane pat" })).toEqual([]);
    expect(await names({ search: "pat@" })).toEqual(["Pat"]);
    expect(await names({ search: "0900001" })).toEqual(["Jane"]);
    // Her number is stored +447700900001: as it's written in the UK, it finds her too, whole or its start.
    expect(await names({ search: "07700 900001" })).toEqual(["Jane"]);
    expect(await names({ search: "07700" })).toEqual(["Jane"]);
    expect(await names({ search: "07701" })).toEqual([]);
    expect(await names({ activity: ["letter"] })).toEqual(["Pat"]);
    expect(await names({ activity: ["registered"] })).toEqual(["Sam", "Jane", "Old"]);
    expect(await names({ activity: ["lumaContact"] })).toEqual(["Jane"]);
    expect(await names({ activity: ["member"] })).toEqual([]);
    expect(await names({ activity: ["letter", "lumaContact"] })).toEqual(["Jane", "Pat"]);
    const unsubscribed = [{ way: "email", topic: "events", reason: "unsubscribed" }] as const;
    expect(await names({ contact: [...unsubscribed] })).toEqual(["Sam"]);
    expect(await names({ contact: [{ way: "email", topic: "events", reason: "not-following" }] })).toEqual(["Old"]);
    expect(await names({ contact: [{ way: "email", topic: "newsletter", reason: "asked" }] })).toEqual(["Pat"]);
    expect(await names({ contact: [...unsubscribed, { way: "email", topic: "newsletter", reason: "asked" }] })).toEqual(
      ["Sam", "Pat"],
    );
    // A member is a yes to the newsletter, whether or not they opted in to it in CiviCRM.
    await member("old@example.com", "2026-09-01", { newsletter: "not_opted_in" });
    expect(await names({ contact: [...unsubscribed] })).toEqual(["Sam"]);
    expect(await names({ contact: [{ way: "email", topic: "newsletter", reason: "member" }] })).toEqual(["Old"]);
    // A block is a no for each of the address's topics, and outranks the unsubscribe.
    const problem = await addRow("email_problems", { address: "sam@example.com", at: "2026-10-13T00:00:00Z" });
    await addRow("email_blocks", { address: "sam@example.com", problem_id: problem.id });
    expect(await names({ contact: [...unsubscribed] })).toEqual([]);
    expect(await names({ contact: [{ way: "email", topic: "events", reason: "blocked" }] })).toEqual(["Sam"]);
    // Any answer for a topic, and a yes.
    const yes = await names({ contact: [{ way: "email", topic: "events", send: "yes" }] });
    expect(yes).not.toContain("Old");
    expect(await names({ contact: [{ way: "email", topic: "events" }] })).toEqual(
      expect.arrayContaining([...yes, "Old"]),
    );
    expect(await names({ contact: [...unsubscribed] })).toEqual([]);
    expect(await names({ sort: "first", dir: "asc" })).toEqual(["Old", "Sam", "Jane", "Pat"]);
    expect(await names({ sort: "first", dir: "desc" })).toEqual(["Pat", "Jane", "Sam", "Old"]);
    expect(await names({ sort: "name", dir: "asc" })).toEqual(["Jane", "Old", "Pat", "Sam"]);
    expect(await names({ sort: "name", dir: "desc" })).toEqual(["Sam", "Pat", "Old", "Jane"]);
    expect(await names({ sort: "events", dir: "desc" })).toEqual(["Sam", "Jane", "Old", "Pat"]);
    expect(await names({ sort: "letters", dir: "desc" })).toEqual(["Pat", "Sam", "Jane", "Old"]);
    expect(await names({ sort: "active", dir: "asc" })).toEqual(["Old", "Pat", "Jane", "Sam"]);
    // Broadcasts each was sent a copy of, whether it went or not: both to Old, the first to Jane, skipped.
    const news = {
      subject: "News",
      topic: "newsletter",
      filter: { list: "supporters", params: {} },
      body: { type: "doc", content: [] },
      created_by: "jo@pauseai.uk",
      sent_from: "hello@pauseai.uk",
      from_name: "PauseAI UK",
      due_at: sql("now()"),
      state: "sent",
    };
    const mailings = await addRows("mailings", { ...news, title: "News 1" }, { ...news, title: "News 2" });
    await query(
      `INSERT INTO broadcast_messages (mailing_id, supporter_id, status, skip_reason, address)
       SELECT m, s.id, CASE WHEN s.name = 'Jane' THEN 'skipped' ELSE 'sent' END,
         CASE WHEN s.name = 'Jane' THEN 'unsubscribed' END, s.name || '@example.com'
       FROM supporters_summary s, unnest($1::int[]) WITH ORDINALITY AS m(m, n)
       WHERE s.name = 'Old' OR (s.name = 'Jane' AND n = 1)`,
      [mailings.map((m) => m.id)],
    );
    expect(await names({ sort: "broadcasts", dir: "desc" })).toEqual(["Old", "Jane", "Sam", "Pat"]);
    const listed = (await listSupporters({ sort: "broadcasts", dir: "desc", page: 1 })).supporters;
    expect(listed.map((s) => s.broadcasts)).toEqual([2, 1, 0, 0]);
    // And the notes staff wrote on each: two on Pat.
    await query(
      `INSERT INTO notes (supporter_id, body, written_by, created_at)
       SELECT s.id, 'Met at the march', 'jo@pauseai.uk', now() FROM supporters_summary s, generate_series(1, 2)
       WHERE s.name = 'Pat'`,
    );
    expect(await names({ sort: "notes", dir: "desc" })).toEqual(["Pat", "Sam", "Jane", "Old"]);
    const noted = (await listSupporters({ sort: "notes", dir: "desc", page: 1 })).supporters;
    expect(noted.map((s) => s.notes)).toEqual([2, 0, 0, 0]);
  });

  it("shows the newest number we may use, and finds supporters by their numbers' answers", async () => {
    await people();
    const jane = async () =>
      (await listSupporters({ sort: "active", dir: "desc", page: 1 })).supporters.find((s) => s.name === "Jane")!;
    // Jane gave Luma her number; once she unsubscribes from the calendar, it's one we may not use.
    await addRow("opt_outs", {
      address: "jane@example.com",
      list: "events",
      source: "luma-webhook",
      source_ref: "w3",
      unsubscribed_at: "2026-10-15T00:00:00Z",
    });
    expect(await jane()).toMatchObject({ phones: ["+447700900001"] });
    const lumaPhone = { way: "text", topic: "events" } as const;
    expect(await names({ contact: [{ ...lumaPhone, reason: "unsubscribed" }] })).toEqual(["Jane"]);
    expect(await names({ contact: [{ ...lumaPhone, reason: "following" }] })).toEqual([]);
    // The same number given on joining as a volunteer is one we may use; a number found by email or phone.
    await member("jane@example.com", "2026-09-01", { name: "Jane", phone: "+447700900001", intent: "volunteer" });
    await linkSupporters();
    expect(await jane()).toMatchObject({ phones: ["+447700900001"] });
    const volunteered = { way: "call", topic: "volunteering", reason: "volunteered" } as const;
    expect(await names({ contact: [volunteered] })).toEqual(["Jane"]);
    expect(await names({ contact: [volunteered, { way: "email", topic: "newsletter", reason: "asked" }] })).toEqual([
      "Jane",
      "Pat",
    ]);
    // Her page has each number once, as phone_number() writes it.
    const details = (await getSupporter((await jane()).id))!;
    expect([...new Set(details.contacts.map((c) => c.phone).filter(Boolean))]).toEqual(["+447700900001"]);
    expect(details.permissions.filter((p) => p.channel === "phone").map((p) => [p.topic, p.way, p.send])).toEqual([
      ["newsletter", "text", "yes"],
      ["events", "text", "no"],
      ["volunteering", "text", "yes"],
      ["volunteering", "call", "yes"],
    ]);
  });

  it("finds by an event only those going to it, whom Luma still lists as its guests", async () => {
    await people();
    // Sam is off Luma's guest list, so isn't going.
    await query("UPDATE luma_guests SET removed_at = now() WHERE user_id = 'usr-2'");
    expect(await names({ event: ["evt-1"] })).toEqual(["Jane", "Old"]);
    expect(await names({ not: { event: ["evt-1"] } })).toContain("Sam");
    const at = await listSupporters({ sort: "name", dir: "asc", page: 1, event: ["evt-1"] });
    expect(at.supporters.map((s) => [s.name, s.registrations])).toEqual([
      ["Jane", [{ event: "evt-1", status: "approved" }]],
      ["Old", [{ event: "evt-1", status: "approved" }]],
    ]);
    // Nor is someone waitlisted, or awaiting approval.
    await query("UPDATE luma_guests SET removed_at = NULL, approval_status = 'waitlist' WHERE user_id = 'usr-2'");
    await query("UPDATE luma_guests SET approval_status = 'pending_approval' WHERE user_id = 'usr-1'");
    expect(await names({ event: ["evt-1"] })).toEqual(["Old"]);
  });

  it("filters by events, campaigns, nation and nearness, and places each", async () => {
    await people();
    expect(await names({ event: ["evt-1"] })).toEqual(["Sam", "Jane", "Old"]);
    expect(await names({ event: ["evt-none", "evt-1"] })).toEqual(["Sam", "Jane", "Old"]);
    expect(await names({ event: ["evt-none"] })).toEqual([]);
    expect((await supporterChoices()).events).toEqual([
      { id: "evt-1", name: "evt-1", startAt: new Date("2026-10-01T18:00:00Z"), timeZone: "Europe/London" },
    ]);
    // The activities its supporters can have, which March to Freeze AI's are fewer of: no members, letters or WhatsApp
    // community.
    expect((await supporterChoices()).badges).toEqual([
      "member",
      "lumaContact",
      "registered",
      "letter",
      "march",
      "marchNearby",
      "paper",
      "whatsapp",
    ]);
    expect((await inOrganisation(WITH_BROADCASTS, supporterChoices)).badges).toEqual([
      "lumaContact",
      "registered",
      "march",
      "marchNearby",
      "paper",
    ]);
    // Every campaign the campaigns table has, as staff make them too.
    expect((await supporterChoices()).campaigns).toContainEqual({
      slug: "support-sobel-bill",
      title: "Support the Artificial Superintelligence Bill",
      lastLetterAt: null,
      onSite: true,
    });
    // pauseai.info's old campaigns have no page on the site.
    expect((await supporterChoices()).campaigns).toContainEqual(
      expect.objectContaining({ slug: "pauseai-info-liability", onSite: false }),
    );
    const [{ campaign }] = await query<{ campaign: string }>("SELECT campaign FROM letters_from_supporters LIMIT 1");
    expect(await names({ campaign, wrote: true })).toEqual(["Pat"]);
    expect(await names({ campaign, wrote: false })).toEqual(["Sam", "Jane", "Old"]);
    // The Event filter's rows have their registrations for its events; the Campaign filter's writers, when they
    // first wrote in it. Without the filter, neither.
    const at = await listSupporters({ sort: "name", dir: "asc", page: 1, event: ["evt-1", "evt-none"] });
    expect(at.supporters.map((s) => [s.name, s.registrations])).toEqual([
      ["Jane", [{ event: "evt-1", status: "approved" }]],
      ["Old", [{ event: "evt-1", status: "approved" }]],
      ["Sam", [{ event: "evt-1", status: "approved" }]],
    ]);
    expect(at.supporters[0]).not.toHaveProperty("wroteAt");
    const writers = await listSupporters({ sort: "name", dir: "asc", page: 1, campaign, wrote: true });
    expect(writers.supporters.map((s) => [s.name, s.wroteAt])).toEqual([["Pat", new Date("2026-06-01T09:00:00Z")]]);
    const others = await listSupporters({ sort: "name", dir: "asc", page: 1, campaign, wrote: false });
    expect(others.supporters[0]).not.toHaveProperty("wroteAt");
    expect(others.supporters[0]).not.toHaveProperty("registrations");
    // Jane's postcode, which the import looked up, places her in Manchester; the others' events are in London.
    const page = await listSupporters({ sort: "name", dir: "asc", page: 1 });
    expect(page.supporters.map((s) => [s.name, s.place?.name, s.place?.basis])).toEqual([
      ["Jane", "Manchester", "postcode"],
      ["Old", "London", "event"],
      ["Pat", undefined, undefined],
      ["Sam", "London", "event"],
    ]);
    // London, which the import looked up as the events' town, is in England too.
    expect(await names({ region: ["england"] })).toEqual(["Sam", "Jane", "Old"]);
    expect(await names({ region: ["wales"] })).toEqual([]);
    // Manchester is within 50 miles of Leeds, but not 25; London is neither. A place postcodes.io doesn't know finds no one.
    const near = await listSupporters({ sort: "name", dir: "asc", page: 1, near: { text: "Leeds", miles: 50 } });
    expect(near.near).toMatchObject({ place: "Leeds" });
    expect(near.supporters.map((s) => s.name)).toEqual(["Jane"]);
    expect(await names({ near: { text: "Leeds", miles: 25 } })).toEqual([]);
    const nowhere = await listSupporters({ sort: "name", dir: "asc", page: 1, near: { text: "Atlantis", miles: 50 } });
    expect(nowhere).toMatchObject({ total: 0, near: null });
    server.use(http.get("https://api.postcodes.io/postcodes/:postcode", () => new HttpResponse(null, { status: 500 })));
    expect(
      await listSupporters({ sort: "name", dir: "asc", page: 1, near: { text: "Leeds", miles: 50 } }),
    ).toMatchObject({
      total: 0,
      near: "failed",
    });
  });

  it("finds a place for the Near filter in the organisation's list of postal codes where its places aren't looked up", async () => {
    await inOrganisation(ALLIANCE_ORGANISATION, async () => {
      await addRow("postcode_places", {
        postcode: "94103",
        place: "San Francisco",
        region: "CA",
        latitude: 37.7725,
        longitude: -122.4147,
      });
      const near = await listSupporters({ sort: "name", dir: "asc", page: 1, near: { text: "94103", miles: 25 } });
      expect(near).toMatchObject({ total: 0, near: { place: "San Francisco", region: "CA" } });
      const nowhere = await listSupporters({ sort: "name", dir: "asc", page: 1, near: { text: "Zzyzx", miles: 25 } });
      expect(nowhere).toMatchObject({ total: 0, near: null });
    });
  });

  it("finds a city anywhere in the world for the Near filter there too, by its name, and those placed near it", async () => {
    await inOrganisation(ALLIANCE_ORGANISATION, async () => {
      await addRow("postcode_places", {
        postcode: "94103",
        place: "San Francisco",
        region: "CA",
        latitude: 37.7725,
        longitude: -122.4147,
      });
      await addRow("form_entries", { form: "march-2027-02", email: "sam@example.com", name: "Sam", postcode: "94103" });
      await linkSupporters();
      await refreshSupportersList();
      const list = (text: string) => listSupporters({ sort: "name", dir: "asc", page: 1, near: { text, miles: 25 } });
      // The list of the world's cities says where each is, its region and its country.
      const near = await list("san francisco");
      expect(near.near).toEqual({
        latitude: 37.77493,
        longitude: -122.41942,
        place: "San Francisco, California, United States",
        region: null,
      });
      expect(near.supporters.map((s) => s.name)).toEqual(["Sam"]);
      expect(await list("Leeds")).toMatchObject({ total: 0, near: { place: "Leeds, England, United Kingdom" } });
      // Someone who picked a city on a form is found near it, and near nowhere else.
      await addRow("city_places", {
        geonames_id: 2950159,
        name: "Berlin",
        country: "DE",
        latitude: 52.52437,
        longitude: 13.41053,
      });
      await addRow("form_entries", {
        form: "march-interest-city",
        email: "lena.meyer@example.com",
        name: "Lena",
        city: "Berlin",
        geonames_id: 2950159,
      });
      await linkSupporters();
      await refreshSupportersList();
      const berlin = await list("Berlin");
      expect(berlin.near).toMatchObject({ place: "Berlin, State of Berlin, Germany" });
      expect(berlin.supporters.map((s) => [s.name, s.place?.name])).toEqual([["Lena", "Berlin"]]);
      expect((await list("san francisco")).supporters.map((s) => s.name)).toEqual(["Sam"]);
      expect(await list("Paris, US")).toMatchObject({ total: 0, near: { place: "Paris, Texas, United States" } });
      // A state after a comma, by its code, is one of the organisation's own.
      expect(await list("Vancouver, WA")).toMatchObject({ near: { place: "Vancouver, Washington, United States" } });
    });
  });

  it("leaves out those with any of a filter's values, alone and with those it finds", async () => {
    await people();
    // At evt-2, Jane is approved and Sam declined, which isn't being at it.
    await importPeople([
      { user: "usr-1", email: "jane@example.com", name: "Jane", event: "evt-2", registeredAt: "2026-10-20T10:00:00Z" },
      {
        user: "usr-2",
        email: "sam@example.com",
        name: "Sam",
        event: "evt-2",
        status: "declined",
        registeredAt: "2026-10-20T10:00:00Z",
      },
    ]);
    expect(await names({ not: { event: ["evt-2"] } })).toEqual(["Sam", "Pat", "Old"]);
    expect(await names({ not: { event: ["evt-1", "evt-2"] } })).toEqual(["Pat"]);
    expect(await names({ not: { event: ["evt-none"] } })).toEqual(["Jane", "Sam", "Pat", "Old"]);
    expect(await names({ event: ["evt-1"], not: { event: ["evt-2"] } })).toEqual(["Sam", "Old"]);
    expect(await names({ event: ["evt-2"], not: { event: ["evt-2"] } })).toEqual([]);
    expect(await names({ not: { activity: ["letter", "lumaContact"] } })).toEqual(["Sam", "Old"]);
    expect(await names({ not: { contact: [{ way: "email", topic: "newsletter", reason: "asked" }] } })).toEqual([
      "Jane",
      "Sam",
      "Old",
    ]);
    // Jane's postcode and the others' event place them in England; Pat has no place, so isn't in England either.
    expect(await names({ not: { region: ["england"] } })).toEqual(["Pat"]);
  });

  it("gives a supporter's MP, in office for the constituency of the postcode that places them, and none without one", async () => {
    await people();
    // Her postcode, which the import looked up, is in Manchester Central.
    const id = await supporterWith("jane@example.com");
    expect((await getSupporter(id))!.mp).toBeNull();
    const mp = await addTestPolitician({
      name: "Mo Manchester",
      constituency: "Manchester Central",
      airtableId: "recMo",
    });
    expect((await getSupporter(id))!.mp).toEqual({
      id: mp,
      name: "Mo Manchester",
      constituency: "Manchester Central",
      party: "Labour (Co-op)",
    });
    // The MP filter finds her by her MP, and leaves her out; the test MP the letter went to is no choice.
    await query("SELECT refresh_supporters_list()");
    expect((await supporterChoices()).mps).toEqual([
      { id: mp, name: "Mo Manchester", constituency: "Manchester Central" },
    ]);
    expect(await names({ mp: [mp] })).toEqual(["Jane"]);
    expect(await names({ mp: [mp + 1] })).toEqual([]);
    expect(await names({ not: { mp: [mp] } })).toEqual(["Sam", "Pat", "Old"]);
    // Has an MP finds those with any MP, whichever MPs are chosen with it, and leaves them out.
    expect(await names({ hasMp: true })).toEqual(["Jane"]);
    expect(await names({ hasMp: true, mp: [mp + 1] })).toEqual(["Jane"]);
    expect(await names({ not: { hasMp: true } })).toEqual(["Sam", "Pat", "Old"]);
    // Finding those with an MP, the list says each one's; leaving them out, it has nothing to say.
    const found = await listSupporters({ sort: "active", dir: "desc", page: 1, hasMp: true });
    expect(found.supporters[0].mp).toEqual({ name: "Mo Manchester", constituency: "Manchester Central" });
    const left = await listSupporters({ sort: "active", dir: "desc", page: 1, not: { hasMp: true } });
    expect(left.supporters[0]).not.toHaveProperty("mp");
    // One out of office isn't their MP.
    await query("UPDATE notable_people SET status = 'retired' WHERE id = $1", [mp]);
    expect((await getSupporter(id))!.mp).toBeNull();
  });

  it("gives one supporter's details: identities, contact details, links, activity and each list's opt-out", async () => {
    await people();
    const [{ id }] = await query<{ id: number }>(
      "SELECT supporter_id::int AS id FROM supporter_links WHERE luma_user_id = 'usr-2'",
    );
    const sam = (await getSupporter(id))!;
    expect(sam.summary.name).toBe("Sam");
    expect(sam.identities).toEqual([
      { source: "luma", email: "sam@example.com", name: "Sam", seenAt: new Date("2025-01-10T10:00:00Z") },
    ]);
    expect(sam.contacts).toEqual([
      {
        source: "luma",
        at: new Date("2025-01-10T10:00:00Z"),
        phone: null,
        postcode: null,
        addressFirstLine: null,
        latitude: 51.5,
        longitude: -0.1,
        city: "London",
      },
    ]);
    expect(sam.activity.map((a) => a.kind)).toEqual(["opted-out", "luma-contact", "luma-registered"]);
    // Whether we'd contact each address and number about each topic (lib/supporters/permissions-for.server.ts).
    expect(sam.permissions.map((p) => [p.topic, p.send, p.reason])).toEqual([["events", "no", "unsubscribed"]]);

    const [{ id: pat }] = await query<{ id: number }>(
      "SELECT supporter_id::int AS id FROM supporter_links WHERE form_entry_id IS NOT NULL",
    );
    const details = (await getSupporter(pat))!;
    expect(details.permissions.map((p) => [p.address, p.topic, p.send])).toEqual([
      ["pat@example.com", "newsletter", "yes"],
    ]);
    expect(details.contacts).toEqual([
      {
        source: "email-your-mp",
        at: new Date("2026-06-01T09:00:00Z"),
        phone: null,
        postcode: "ZZ9 9ZZ",
        // The first line of the address their letter gave.
        addressFirstLine: "1 Example Street",
        latitude: null,
        longitude: null,
        city: null,
      },
    ]);
    expect(await getSupporter(999)).toBeUndefined();
  });

  it("has, for an opt-out staff recorded, who recorded it and how the person told them, and nothing for another", async () => {
    await importPeople([{ user: "usr-7", email: "kim@example.com", name: "Kim", event: "evt-7" }]);
    await addRows(
      "opt_outs",
      {
        address: "kim@example.com",
        list: "newsletter",
        source_ref: "s1",
        unsubscribed_at: "2026-10-01T00:00:00Z",
        recorded_by: "jo@pauseai.uk",
        how: "At a stall",
      },
      {
        address: "kim@example.com",
        list: "events",
        source: "luma-webhook",
        source_ref: "w1",
        unsubscribed_at: "2026-10-02T00:00:00Z",
        recorded_by: null,
        how: null,
      },
    );
    const { activity } = (await getSupporter(await supporterWith("kim@example.com")))!;
    expect(activity.filter((a) => a.kind === "opted-out").map((a) => [a.title, a.how, a.recordedBy])).toEqual([
      ["events", null, null],
      ["newsletter", "At a stall", "jo@pauseai.uk"],
    ]);
  });
});

let contacts = 0;

/** A member, as CiviCRM gives them, who joined on `joined`. */
async function member(email: string, joined: string, details: TestContactDetails = {}) {
  await addTestContact(++contacts, email, { joined, ...details });
}

/** The supporter with this address. */
async function supporterWith(email: string): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    "SELECT supporter_id::int AS id FROM supporter_links WHERE matched_value = $1 LIMIT 1",
    [email],
  );
  return id;
}

describeWithDatabase("members as supporters", () => {
  useTestDatabase();

  it("links a member to the supporter with their email, with their number, place, joining and what they chose", async () => {
    const mp = await addTestMp();
    await letter("jane@example.com", "Jane Smith", mp, { createdAt: "2026-10-05T09:00:00Z" });
    await member("jane@example.com", "2024-03-23", {
      name: "Jane M",
      phone: "+447700900123",
      city: "Manchester",
      intent: "volunteer",
    });
    expect(await linkSupporters()).toEqual({ supportersAdded: 1, linked: 2 });
    const id = await supporterWith("jane@example.com");
    const jane = (await getSupporter(id))!;
    expect(jane.summary).toMatchObject({
      sources: ["civicrm", "email-your-mp"],
      member: true,
      phones: ["+447700900123"],
      firstSeenAt: new Date("2024-03-23T00:00:00Z"),
    });
    expect(jane.contacts).toContainEqual(
      expect.objectContaining({ source: "civicrm", phone: "+447700900123", city: "Manchester" }),
    );
    expect(jane.activity).toContainEqual(
      expect.objectContaining({
        source: "civicrm",
        at: new Date("2024-03-23T00:00:00Z"),
        kind: "member-joined",
        title: "volunteer",
      }),
    );
    // Her letter's box, the newest yes.
    expect(jane.permissions.find((p) => p.topic === "newsletter")).toMatchObject({
      send: "yes",
      reason: "asked",
      source: "email-your-mp",
    });

    // Merged into another contact with her address: the old one gone, she's still a member, with nothing about leaving.
    await query("UPDATE civicrm_contacts SET gone_at = '2026-11-05T00:00:00Z'");
    await member("jane@example.com", "2024-03-23", { name: "Jane M", phone: "+447700900124" });
    await linkSupporters();
    const merged = (await getSupporter(id))!;
    expect(merged.summary).toMatchObject({ member: true, phones: ["+447700900124"] });
    expect(merged.activity.map((a) => a.kind)).toEqual(["letter", "member-joined"]);

    // Gone altogether: no longer a member, nothing CiviCRM said of her used, and when she left. Her letter's yes holds.
    await query("UPDATE civicrm_contacts SET gone_at = '2026-11-06T00:00:00Z' WHERE gone_at IS NULL");
    const gone = (await getSupporter(id))!;
    expect(gone.summary).toMatchObject({ name: "Jane Smith", member: false, phones: [] });
    expect(gone.contacts.filter((c) => c.source === "civicrm")).toEqual([]);
    expect(gone.activity.filter((a) => a.source === "civicrm").map((a) => [a.kind, a.at])).toEqual([
      ["member-left", new Date("2026-11-06T00:00:00Z")],
      ["member-left", new Date("2026-11-05T00:00:00Z")],
    ]);
    expect(gone.permissions.find((p) => p.topic === "newsletter")).toMatchObject({
      send: "yes",
      source: "email-your-mp",
    });
  });
});

describeWithDatabase("migration 0058_supporters_merged_by_phone", MAKES_DATABASES, () => {
  const db = useDatabaseUpTo("0057");

  it("merges the supporters who already share a UK mobile number into the older, and lists them as one", async () => {
    await lumaUser("usr-1", "jane@example.com", "Jane", "evt-1", { phone: "07700 900001", cityColumn: true });
    await lumaUser("usr-2", "jane.work@example.com", "Jane W", "evt-1", { phone: "+447700900001", cityColumn: true });
    await lumaUser("usr-3", "sam@example.com", "Sam", "evt-1", { phone: "07700 900002", cityColumn: true });
    await query("INSERT INTO supporters (first_seen_at) VALUES (NULL), (NULL), (NULL)");
    await query(
      `INSERT INTO supporter_links (supporter_id, luma_user_id, matched_by, matched_value) VALUES
         (1, 'usr-1', 'email', 'jane@example.com'), (2, 'usr-2', 'email', 'jane.work@example.com'),
         (3, 'usr-3', 'email', 'sam@example.com')`,
    );
    await queryAsOwner("REFRESH MATERIALIZED VIEW supporters_list");

    expect(migrate(db.url, { appliedUpTo: "0057" })).toContain("0058_supporters_merged_by_phone");

    expect(await query("SELECT supporter_id::int AS id, luma_user_id FROM supporter_links ORDER BY 2")).toEqual([
      { id: 1, luma_user_id: "usr-1" },
      { id: 1, luma_user_id: "usr-2" },
      { id: 3, luma_user_id: "usr-3" },
    ]);
    expect(await query("SELECT from_id::int AS from_id, into_id::int AS into_id FROM supporter_merges")).toEqual([
      { from_id: 2, into_id: 1 },
    ]);
    expect(await query("SELECT id::int AS id, first_seen_at FROM supporters ORDER BY id")).toEqual([
      { id: 1, first_seen_at: new Date("2026-09-20T10:00:00Z") },
      { id: 3, first_seen_at: null },
    ]);
    expect(await query("SELECT id::int AS id FROM supporters_listed ORDER BY id")).toEqual([{ id: 1 }, { id: 3 }]);
  });
});
