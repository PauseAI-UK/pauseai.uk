import { staffHref } from "@/lib/staff-links";
import { ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { onLiveSiteAt } from "@/tests/site";
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import type { FlowLumaGuest } from "@/lib/server/fixtures/flow-luma";
import {
  addStaff as addStaffHere,
  addRow,
  describeWithDatabase,
  importFromLuma,
  useTestDatabase,
} from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import { sql } from "@/tests/build";
import { query, transaction } from "@/lib/server/db.server";
import { recordProblem } from "@/lib/email/email.server";
import { EVENTS_PAGE_SIZE } from "./list";
import { eventsSearch } from "./list-search";
import { assignRuleOwners, ownerEmails, setEventDoc, setEventOwner } from "./staff-events.server";
import { eventsPage } from "./list-page.server";
import { eventEmailsCopy } from "./sent-copy";

type Sent = { From: string; To: string; Cc?: string; ReplyTo?: string; Subject: string; TextBody: string; Tag: string };

/** Records each email sent through Postmark. */
function postmark() {
  const sent: Sent[] = [];
  server.use(
    http.post("https://api.postmarkapp.com/email", async ({ request }) => {
      sent.push((await request.json()) as Sent);
      return HttpResponse.json({ ErrorCode: 0, MessageID: randomUUID() });
    }),
  );
  return sent;
}

const NOW = "2026-11-02T12:00:00.000Z";

/** One of our events, or with `view`, one another calendar runs; in London unless said, at `venue` if given. */
async function addEvent(
  id: string,
  startAt: string,
  {
    city = "London" as string | null,
    venue = null as string | null,
    guestsOnly = false,
    tags = [] as string[],
    access = "manage",
    removed = false,
  } = {},
) {
  const location = city && { city, ...(venue && { address: venue }) };
  await addRow("luma_events", {
    id,
    name: `Event ${id}`,
    url: id,
    start_at: startAt,
    access,
    location,
    location_visibility: guestsOnly ? "guests-only" : "public",
    tags,
    removed_at: removed ? sql("now()") : null,
  });
}

/** Gives each of `emails` a staff account here, as the organisation's staff, whom an event can be given to. */
async function addStaff(...emails: string[]) {
  for (const email of emails) await addStaffHere(email, ["outreach"]);
}

/** A guest of `eventId` on Luma, approved unless said otherwise. */
const guest = (id: string, eventId: string, status: FlowLumaGuest["approval_status"] = "approved"): FlowLumaGuest => ({
  ...lumaGuest(eventId, { name: id, email: `${id}@example.com`, user: `usr-${id}` }, "2026-11-01T10:00:00Z"),
  id,
  approval_status: status,
});

const owners = () =>
  query<{ event_id: string; owner: string; assigned_by: string }>(
    "SELECT event_id, owner, assigned_by FROM event_owners ORDER BY event_id",
  );
const audit = () => query("SELECT actor, action, details FROM audit_log ORDER BY id");

/** An ISO time `n` days from the database's now. */
const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

beforeEach(() => {
  vi.stubEnv("POSTMARK_SERVER_TOKEN", "server-token");
  vi.stubEnv("FIXTURE_NOW", NOW);
  vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
});
afterEach(() => vi.unstubAllEnvs());

describeWithDatabase("staff events", () => {
  useTestDatabase();

  it("gives every event to come for lists by a grouping, not a page, soonest first: on Luma, ours, and earlier today, but not yesterday's", async () => {
    await addStaff("jo@pauseai.uk");
    const count = EVENTS_PAGE_SIZE + 1;
    for (let i = 0; i < count; i++)
      await addEvent(`evt-${i}`, new Date(Date.parse(NOW) + (i + 1) * 3_600_000).toISOString());
    await addEvent("evt-earlier-today", new Date(Date.parse(NOW) - 60_000).toISOString());
    await addEvent("evt-yesterday", new Date(Date.parse(NOW) - 86_400_000).toISOString());
    await addEvent("evt-removed", "2026-12-01T18:00:00Z", { removed: true });
    await addEvent("evt-theirs", "2026-12-01T18:00:00Z", { access: "view" });
    const { events, total, pages, staff } = await eventsPage(eventsSearch({ group: "owner" }).filter);
    expect(events).toHaveLength(count + 1);
    expect([total, pages]).toEqual([count + 1, 1]);
    expect(events[0].id).toBe("evt-earlier-today");
    expect(events[0]).not.toHaveProperty("hostEmails");
    expect(events.map((event) => event.id)).not.toContain("evt-yesterday");
    expect(staff).toEqual(["jo@pauseai.uk"]);
  });

  it("lists our events to come, soonest first, or those past, latest first, with who's going, their owners and docs", async () => {
    await addStaff("jo@pauseai.uk", "sean@pauseai.uk");
    // The one to come, with two going, one on the waitlist, and one who was going and is no longer on Luma's list.
    const soon = (guests: FlowLumaGuest[]) =>
      lumaEvent(
        "evt-soon",
        "Event evt-soon",
        "2026-11-10T18:00:00Z",
        { city: "London", address: "Friends House" },
        {
          url: "https://luma.com/evt-soon",
          tags: [{ id: "tag-london", name: "London" }],
          location_visibility: "guests-only",
          guests,
        },
      );
    const guests = [guest("gst-1", "evt-soon"), guest("gst-2", "evt-soon"), guest("gst-3", "evt-soon", "waitlist")];
    await importFromLuma({ events: [soon([...guests, guest("gst-4", "evt-soon")])] });
    // The next run finds one gone from Luma.
    await importFromLuma({ events: [soon(guests)] });
    await addEvent("evt-later", "2026-12-01T18:00:00Z", { city: null, removed: true });
    await addEvent("evt-october", "2026-10-20T18:00:00Z", { city: "Oxford", tags: ["Oxford", "Big events"] });
    await addEvent("evt-old", "2025-03-01T18:00:00Z");
    await addEvent("evt-theirs", "2026-11-12T18:00:00Z", { access: "view" });
    await addRow("event_owners", { event_id: "evt-october", owner: "jo@pauseai.uk", assigned_by: "sync" });
    await addRow("event_docs", {
      event_id: "evt-soon",
      url: "https://docs.google.com/document/d/soon",
      set_by: "jo@pauseai.uk",
    });

    const future = await eventsPage(eventsSearch({}).filter);
    expect(future.now).toEqual(new Date(NOW));
    expect(future.staff).toEqual(["jo@pauseai.uk", "sean@pauseai.uk"]);
    // Every tag of our events, of either tab, for the filter.
    expect(future.tags).toEqual(["Big events", "London", "Oxford"]);
    // Taken off Luma, left out unless asked for.
    expect([future.total, future.pages]).toEqual([1, 1]);
    expect(future.events).toEqual([
      {
        id: "evt-soon",
        name: "Event evt-soon",
        url: "https://luma.com/evt-soon",
        startAt: new Date("2026-11-10T18:00:00.000Z"),
        timeZone: "Europe/London",
        venue: "Friends House",
        city: "London",
        locationType: "offline",
        tags: ["London"],
        taggedOnline: false,
        calendarTagged: true,
        removed: false,
        visibility: "public",
        requireApproval: false,
        locationVisibility: "guests-only",
        customQuestions: false,
        going: 2,
        owner: null,
        doc: "https://docs.google.com/document/d/soon",
        hosts: [],
      },
    ]);
    expect((await eventsPage(eventsSearch({ mark: "removed" }).filter)).events).toEqual([
      expect.objectContaining({ id: "evt-later", city: null, removed: true, going: 0 }),
    ]);
    const past = await eventsPage(eventsSearch({ when: "past" }).filter);
    expect(past.events.map((event) => [event.id, event.owner])).toEqual([
      ["evt-october", "jo@pauseai.uk"],
      ["evt-old", null],
    ]);
    // One that asks questions of its own is marked, and found by the mark; one that asks none, read or not, isn't.
    await query("UPDATE luma_events SET questions = '{}' WHERE id = 'evt-old'");
    await query(`UPDATE luma_events SET questions = '{"What''s your postcode?"}' WHERE id = 'evt-october'`);
    const asking = await eventsPage(eventsSearch({ when: "past", mark: "questions" }).filter);
    expect(asking.events.map((event) => [event.id, event.customQuestions])).toEqual([["evt-october", true]]);
  });

  it("finds none with no events", async () => {
    expect(await eventsPage(eventsSearch({}).filter)).toMatchObject({
      events: [],
      total: 0,
      tags: [],
    });
  });

  it("gives each event's hosts by name, those with none last, each with their supporter, and searches their names and emails, but never gives the emails", async () => {
    const hosts = [
      { id: "usr-n", email: "nameless@example.com", name: null },
      { id: "usr-b", email: "bea@example.com", name: "bea Brown" },
      { id: "usr-a", email: "al@example.com", name: "Al Adams" },
    ];
    await importFromLuma({
      events: [
        lumaEvent("evt-1", "Event evt-1", "2026-11-10T18:00:00Z", { city: "London" }, { hosts }),
        lumaEvent("evt-2", "Event evt-2", "2026-11-11T18:00:00Z", { city: "London" }),
      ],
    });
    // The import links every host to a supporter.
    const supporterOf = async (user: string) =>
      (
        await query<{ id: number }>("SELECT supporter_id::int AS id FROM supporter_links WHERE luma_user_id = $1", [
          user,
        ])
      )[0].id;
    const page = await eventsPage(eventsSearch({}).filter);
    expect(page.events.map((event) => [event.id, event.hosts])).toEqual([
      [
        "evt-1",
        [
          { name: "Al Adams", supporterId: await supporterOf("usr-a") },
          { name: "bea Brown", supporterId: await supporterOf("usr-b") },
          { name: "", supporterId: await supporterOf("usr-n") },
        ],
      ],
      ["evt-2", []],
    ]);
    expect(JSON.stringify(page)).not.toContain("@example.com");
    expect((await eventsPage(eventsSearch({ q: "nameless@" }).filter)).events.map((e) => e.id)).toEqual(["evt-1"]);
    expect((await eventsPage(eventsSearch({ q: "Al Adams" }).filter)).events.map((e) => e.id)).toEqual(["evt-1"]);
  });

  it("links a new owner to the events page of the organisation they were chosen at", async () => {
    // Choosing is a Server Action, here at March to Freeze AI's address.
    onLiveSiteAt(ALLIANCE_ORGANISATION);
    const sent = postmark();
    await addStaff("jo@pauseai.uk", "sean@pauseai.uk");
    await addEvent("evt-1", "2026-11-10T18:00:00Z");
    await setEventOwner("evt-1", "sean@pauseai.uk", "jo@pauseai.uk");
    expect(sent).toHaveLength(1);
    expect(sent[0].TextBody).toContain(`${ALLIANCE_ORIGIN}${staffHref.events}?q=Event+evt-1`);
  });

  it("changes an event's owner, logs it, and emails the new owner, whoever chose them, copied to the one before", async () => {
    const sent = postmark();
    await addStaff("jo@pauseai.uk", "sean@pauseai.uk", "joseph@pauseai.uk");
    await addEvent("evt-1", "2026-11-10T18:00:00Z");
    const body = (owner: string, previous: string | null, by: string) =>
      eventEmailsCopy.ownerEmail.body({
        events: [{ name: "Event evt-1", when: "Tue 10 Nov 2026, 18:00", url: "https://luma.com/evt-1" }],
        owner,
        previous,
        by,
        // The events page, searched for the event, for whoever gets it.
        link: `https://pauseai.uk${staffHref.events}?q=Event+evt-1`,
      });

    // A first owner: only them.
    expect(await setEventOwner("evt-1", "sean@pauseai.uk", "jo@pauseai.uk")).toEqual(["sean@pauseai.uk"]);
    expect(await owners()).toEqual([{ event_id: "evt-1", owner: "sean@pauseai.uk", assigned_by: "jo@pauseai.uk" }]);
    expect(sent).toEqual([
      expect.objectContaining({
        To: "sean@pauseai.uk",
        Subject: eventEmailsCopy.ownerEmail.subject(1, "Event evt-1", "sean@pauseai.uk"),
        TextBody: body("sean@pauseai.uk", null, "jo@pauseai.uk"),
        Tag: "staff-alert",
      }),
    ]);
    expect(sent[0].Cc).toBeUndefined();
    // To them alone: no one else for a reply to reach.
    expect(sent[0].ReplyTo).toBeUndefined();
    expect(sent[0].TextBody).toContain("jo@pauseai.uk");

    // The same owner again changes nothing.
    expect(await setEventOwner("evt-1", "sean@pauseai.uk", "jo@pauseai.uk")).toBeUndefined();
    expect(sent).toHaveLength(1);

    // Changed by someone else: one email, to the new owner, copied to the one before.
    expect(await setEventOwner("evt-1", "joseph@pauseai.uk", "jo@pauseai.uk")).toEqual([
      "joseph@pauseai.uk",
      "sean@pauseai.uk",
    ]);
    expect(sent[1]).toMatchObject({
      To: "joseph@pauseai.uk",
      Cc: "sean@pauseai.uk",
      // A reply reaches them both, not noreply.
      ReplyTo: "joseph@pauseai.uk, sean@pauseai.uk",
      TextBody: body("joseph@pauseai.uk", "sean@pauseai.uk", "jo@pauseai.uk"),
    });

    // Taken by yourself: to you, copied to the one before.
    expect(await setEventOwner("evt-1", "jo@pauseai.uk", "jo@pauseai.uk")).toEqual([
      "jo@pauseai.uk",
      "joseph@pauseai.uk",
    ]);
    expect(sent[2]).toMatchObject({
      To: "jo@pauseai.uk",
      Cc: "joseph@pauseai.uk",
      TextBody: body("jo@pauseai.uk", "joseph@pauseai.uk", "jo@pauseai.uk"),
    });

    // Given back by its owner before: to the new one, copied to them.
    expect(await setEventOwner("evt-1", "joseph@pauseai.uk", "jo@pauseai.uk")).toEqual([
      "joseph@pauseai.uk",
      "jo@pauseai.uk",
    ]);
    expect(sent[3]).toMatchObject({ To: "joseph@pauseai.uk", Cc: "jo@pauseai.uk" });
    expect(sent).toHaveLength(4);

    expect(await owners()).toEqual([{ event_id: "evt-1", owner: "joseph@pauseai.uk", assigned_by: "jo@pauseai.uk" }]);
    expect(await audit()).toEqual(
      [
        [null, "sean@pauseai.uk"],
        ["sean@pauseai.uk", "joseph@pauseai.uk"],
        ["joseph@pauseai.uk", "jo@pauseai.uk"],
        ["jo@pauseai.uk", "joseph@pauseai.uk"],
      ].map(([previous, owner]) => ({
        actor: "jo@pauseai.uk",
        action: "set event owner",
        details: { eventId: "evt-1", owner, previous },
      })),
    );
  });

  it("emails you when you take an event that had no owner", async () => {
    const sent = postmark();
    await addStaff("jo@pauseai.uk");
    await addEvent("evt-1", "2026-11-10T18:00:00Z");
    expect(await setEventOwner("evt-1", "jo@pauseai.uk", "jo@pauseai.uk")).toEqual(["jo@pauseai.uk"]);
    expect(sent).toEqual([
      expect.objectContaining({
        To: "jo@pauseai.uk",
        Subject: eventEmailsCopy.ownerEmail.subject(1, "Event evt-1", "jo@pauseai.uk"),
      }),
    ]);
    expect(sent[0].TextBody).toContain("You took it on");
  });

  it("sets, changes and clears an event's Google Doc, logging each, but only for one of ours", async () => {
    await addEvent("evt-1", "2026-11-10T18:00:00Z");
    await addEvent("evt-theirs", "2026-11-10T18:00:00Z", { access: "view" });
    const docs = () => query("SELECT event_id, url, set_by FROM event_docs");
    const first = "https://docs.google.com/document/d/first";
    const second = "https://drive.google.com/file/d/second";

    expect(await setEventDoc("evt-1", first, "jo@pauseai.uk")).toBe(true);
    expect(await setEventDoc("evt-1", first, "jo@pauseai.uk")).toBe(false);
    expect(await setEventDoc("evt-1", second, "sean@pauseai.uk")).toBe(true);
    expect(await docs()).toEqual([{ event_id: "evt-1", url: second, set_by: "sean@pauseai.uk" }]);
    expect(await setEventDoc("evt-1", null, "jo@pauseai.uk")).toBe(true);
    expect(await docs()).toEqual([]);
    expect(await setEventDoc("evt-theirs", first, "jo@pauseai.uk")).toBe(false);
    expect(await setEventDoc("evt-none", first, "jo@pauseai.uk")).toBe(false);
    expect(await audit()).toEqual([
      { actor: "jo@pauseai.uk", action: "set event doc", details: { eventId: "evt-1", url: first, previous: null } },
      {
        actor: "sean@pauseai.uk",
        action: "set event doc",
        details: { eventId: "evt-1", url: second, previous: first },
      },
      { actor: "jo@pauseai.uk", action: "set event doc", details: { eventId: "evt-1", url: null, previous: second } },
    ]);
  });

  it("says it emailed no one when the email couldn't go", async () => {
    postmark();
    await addStaff("jo@pauseai.uk", "sean@pauseai.uk");
    await addEvent("evt-1", "2026-11-10T18:00:00Z");
    await recordProblem({ address: "sean@pauseai.uk", messageId: null, kind: "hard", reason: "Gone", canReset: true });
    expect(await setEventOwner("evt-1", "sean@pauseai.uk", "jo@pauseai.uk")).toEqual([]);
  });

  it("gives no owner to an event that isn't ours or doesn't exist, or to an address with no account", async () => {
    await addStaff("jo@pauseai.uk");
    await addEvent("evt-theirs", "2026-11-10T18:00:00Z", { access: "view" });
    await addEvent("evt-ours", "2026-11-10T18:00:00Z");
    expect(await setEventOwner("evt-theirs", "jo@pauseai.uk", "jo@pauseai.uk")).toBeUndefined();
    expect(await setEventOwner("evt-none", "jo@pauseai.uk", "jo@pauseai.uk")).toBeUndefined();
    expect(await setEventOwner("evt-ours", "nobody@pauseai.uk", "jo@pauseai.uk")).toBeUndefined();
    expect(await owners()).toEqual([]);
  });

  it("gives events to come with no owner theirs by the rules, if they have an account, and emails each once", async () => {
    const sent = postmark();
    await addStaff("joseph@pauseai.uk", "sean@pauseai.uk", "jo@pauseai.uk");
    await addEvent("evt-london", days(5));
    await addEvent("evt-london-2", days(6));
    await addEvent("evt-oxford", days(7), { city: "Oxford" });
    await addEvent("evt-oxford-tag", days(8), { city: null, tags: ["Oxford"] });
    await addEvent("evt-owned", days(9));
    await addEvent("evt-past", days(-9));
    await addEvent("evt-removed", days(9), { removed: true });
    await addEvent("evt-theirs", days(9), { access: "view" });
    await addRow("event_owners", { event_id: "evt-owned", owner: "jo@pauseai.uk", assigned_by: "jo@pauseai.uk" });

    const given = await transaction((db) => assignRuleOwners(db));
    expect(given).toEqual(
      new Map([
        ["joseph@pauseai.uk", ["evt-london", "evt-london-2"]],
        ["sean@pauseai.uk", ["evt-oxford", "evt-oxford-tag"]],
      ]),
    );
    expect(await owners()).toEqual([
      { event_id: "evt-london", owner: "joseph@pauseai.uk", assigned_by: "sync" },
      { event_id: "evt-london-2", owner: "joseph@pauseai.uk", assigned_by: "sync" },
      { event_id: "evt-owned", owner: "jo@pauseai.uk", assigned_by: "jo@pauseai.uk" },
      { event_id: "evt-oxford", owner: "sean@pauseai.uk", assigned_by: "sync" },
      { event_id: "evt-oxford-tag", owner: "sean@pauseai.uk", assigned_by: "sync" },
    ]);
    expect(await audit()).toContainEqual({
      actor: "sync",
      action: "set event owner",
      details: { eventId: "evt-oxford", owner: "sean@pauseai.uk", previous: null },
    });

    await ownerEmails(given);
    expect(sent.map((email) => [email.To, email.Subject])).toEqual([
      ["joseph@pauseai.uk", eventEmailsCopy.ownerEmail.subject(2, "Event evt-london", "joseph@pauseai.uk")],
      ["sean@pauseai.uk", eventEmailsCopy.ownerEmail.subject(2, "Event evt-oxford", "sean@pauseai.uk")],
    ]);
    expect(sent[0].TextBody).toContain("https://luma.com/evt-london-2");
    // For several, the events page filtered to the owner.
    expect(sent[0].TextBody).toContain(`https://pauseai.uk${staffHref.events}?owner=joseph%40pauseai.uk`);
  });

  it("leaves an event with no owner when its owner by the rules has no account", async () => {
    await addEvent("evt-london", days(5));
    expect(await transaction((db) => assignRuleOwners(db))).toEqual(new Map());
    expect(await owners()).toEqual([]);
  });
});
