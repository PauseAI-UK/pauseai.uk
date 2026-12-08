import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { stripsOf, sweepNotifications, waitingByPart } from "@/lib/email/notify.server";
import { watchersOf } from "@/lib/email/watchers.server";
import { query } from "@/lib/server/db.server";
import { refreshSupportersList } from "@/lib/supporters/facts.server";
import { phoneNumber } from "@/lib/phone";
import type { FlowLumaGuest } from "@/lib/server/fixtures/flow-luma";
import {
  addRow,
  describeWithDatabase,
  importFromLuma,
  importFromLumaLater,
  refuseWrites,
  useTestDatabase,
} from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import { server } from "@/tests/fixtures/msw";
import { ADMIN, footed, notifications, toStaff } from "@/tests/notifications";
import { conferenceCopy } from "./copy";
import { createConference } from "./records.server";
import { conferenceForSignup, signUp } from "./signups.server";
import type { NewSignup } from "./signups";
import {
  conferenceWaiting,
  countConferenceWaiting,
  decidePlace,
  placesWaiting,
  reviewOf,
  reviewToShow,
  waitingFor,
} from "./waiting.server";

const JO = "jo@pauseai.uk";
const SAM = "sam@pauseai.uk";
const UPDATE = "https://public-api.luma.com/v1/events/guests/update-status";
const words = conferenceCopy.waitingNotification;

/** A guest on Luma, and the event they're a guest of. */
type Guest = FlowLumaGuest & { event: string };

/** A guest on Luma: their user, at `event`, with a status, registered `at`, giving Luma `phone` if any. */
function guest(
  id: string,
  user: string,
  email: string,
  event: string,
  status: FlowLumaGuest["approval_status"],
  at: string,
  phone?: string,
): Guest {
  // Their name on Luma is their address's first part, capitalised: Jane for jane@example.com.
  const local = email.split("@")[0];
  const name = local[0].toUpperCase() + local.slice(1);
  return {
    ...lumaGuest(event, { name, email, user }, at),
    id,
    approval_status: status,
    event,
    ...(phone && { phone_number: phone }),
  };
}

/** One of our events on Luma, starting at `startAt`, with those of `guests` at it, tagged with `tags`. */
function event(id: string, startAt: string, guests: Guest[], { approval = false, tags = [] as string[] } = {}) {
  return lumaEvent(id, `The ${id}`, startAt, null, {
    url: `https://luma.com/page-${id}`,
    require_approval: approval,
    tags: tags.map((name) => ({ id: `tag-${name}`, name })),
    guests: guests.filter((one) => one.event === id),
  });
}

/** Our calendar on Luma: the conference's Saturday, panel, its places needing approval, and lobby, with `guests`. */
const calendar = (guests: Guest[] = []) => [
  event("evt-saturday", "2027-02-27T10:00:00Z", guests),
  event("evt-panel", "2027-02-28T18:30:00Z", guests, { approval: true }),
  event("evt-lobby", "2027-03-02T11:00:00Z", guests),
];

/** PauseCon, of a Saturday, the panel and the lobby, made by Jo, who so watches it, with our calendar's `events`: its ID. */
async function pausecon(events = calendar()): Promise<number> {
  await importFromLuma({ events });
  await createConference(
    "pausecon",
    { name: "PauseCon", nights: ["2027-02-26"], events: ["evt-saturday", "evt-panel", "evt-lobby"] },
    JO,
  );
  return (await conferenceForSignup("pausecon"))!.id;
}

/**
 * Someone signing up by the form, now, for `events`, asking for a bed or
 * not; with no number unless `phone` gives one, which links each sign-up
 * with it to one supporter.
 */
async function signs(
  name: string,
  email: string,
  events: string[],
  bed: boolean,
  answers: NewSignup["answers"] = [],
  phone: NewSignup["phone"] = null,
) {
  const conference = (await conferenceForSignup("pausecon"))!;
  await signUp(conference, "pausecon-london-2027", {
    name,
    email,
    phone,
    postcode: "SW1A 1AA",
    addressFirstLine: null,
    consent: false,
    utmSource: null,
    events,
    bed,
    answers,
  });
}

/** The notifications open of people waiting: each conference's ID and how many. */
const open = () =>
  query<{ conference: number; people: number }>(
    `SELECT conference_id::int AS conference, (facts->>'people')::int AS people FROM notifications
     WHERE kind = 'conference-waiting' AND ended_at IS NULL ORDER BY conference_id`,
  );

/** What Luma is sent to decide guests' places; failing for the guests in `fails`. */
function lumaDecides(fails: string[] = []) {
  const sent: unknown[] = [];
  server.use(
    http.post(UPDATE, async ({ request }) => {
      const body = (await request.json()) as { guest_id: string };
      sent.push(body);
      return fails.includes(body.guest_id) ? new HttpResponse("Down", { status: 500 }) : HttpResponse.json({});
    }),
    http.post("https://public-api.luma.com/v1/events/guests/add", () => HttpResponse.json({})),
  );
  return sent;
}

beforeEach(() => {
  vi.stubEnv("LUMA_API_KEY", "key");
  vi.stubEnv("FIXTURE_NOW", "2027-01-04T19:02:00.000Z");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describeWithDatabase("people waiting at a conference", () => {
  useTestDatabase();

  it("lists each person waiting for a place or a bed, who asked first first, with their answers and history", async () => {
    lumaDecides();
    // Lee's pending place was on Luma, then taken off.
    const lee = guest("gst-lee", "usr-lee", "lee@example.com", "evt-panel", "pending_approval", "2025-12-31T10:00:00Z");
    const id = await pausecon(calendar([lee]));
    // Jane asks by the form for the panel and a bed; Luma holds her place as pending.
    await signs("Jane Smith", "jane@example.com", ["evt-saturday", "evt-panel"], true, [
      { question: "Are you 18 or over?", answer: "Yes", fixed: true },
      { question: "Why do you want to come?", answer: "To hear the panel." },
    ]);
    // Tom asks for a bed alone.
    await signs("Tom Brown", "tom@example.com", ["evt-lobby"], true);
    // Ali comes to the lobby, wanting nothing staff decide.
    await signs("Ali Khan", "ali@example.com", ["evt-lobby"], false);
    // Kim's pending under one Luma account, and going under another with the same address: each account is its
    // own registration, so the pending one waits. Priya registers for the panel on Luma alone.
    await importFromLumaLater({
      events: calendar([
        guest("gst-jane-sat", "usr-jane", "jane@example.com", "evt-saturday", "approved", "2026-01-01T10:00:00Z"),
        guest("gst-jane", "usr-jane", "jane@example.com", "evt-panel", "pending_approval", "2026-01-01T10:00:00Z"),
        guest("gst-kim-1", "usr-kim-1", "kim@example.com", "evt-panel", "pending_approval", "2025-12-31T10:00:00Z"),
        guest("gst-kim-2", "usr-kim-2", "kim@example.com", "evt-panel", "approved", "2026-01-02T10:00:00Z"),
        guest("gst-priya", "usr-priya", "priya@example.com", "evt-panel", "pending_approval", "2025-12-30T09:00:00Z"),
      ]),
    });
    await query(
      `INSERT INTO notes (supporter_id, body, written_by, created_at)
       SELECT supporter_id, 'Ran the Leeds stall', 'jo@pauseai.uk', now() FROM supporter_links WHERE luma_user_id = 'usr-jane'`,
    );
    await refreshSupportersList();
    const waiting = await waitingFor(id);
    expect(waiting.map((person) => person.name)).toEqual(["Priya", "Kim", "Jane Smith", "Tom Brown"]);
    const [priya, kim, jane, tom] = waiting;
    expect(kim).toMatchObject({ key: "uusr-kim-1", places: [{ guest: "gst-kim-1" }] });
    expect(priya).toEqual({
      key: "uusr-priya",
      // The import linked her to a supporter, whom her registration is all the site knows of.
      supporter: expect.any(Number),
      name: "Priya",
      email: "priya@example.com",
      since: new Date("2025-12-30T09:00:00Z"),
      events: 1,
      letters: 0,
      member: false,
      firstSeen: new Date("2025-12-30T09:00:00Z"),
      lastActive: new Date("2025-12-30T09:00:00Z"),
      firstSource: "luma",
      notes: 0,
      places: [
        {
          guest: "gst-priya",
          event: "evt-panel",
          eventName: "The evt-panel",
          startAt: new Date("2027-02-28T18:30:00Z"),
        },
      ],
      bed: false,
      signup: null,
      answers: [],
      bigEvents: [],
    });
    expect(jane).toMatchObject({
      supporter: expect.any(Number),
      events: 2,
      letters: 0,
      member: false,
      // She first came through Luma, before her form, and a note on her counts.
      firstSeen: new Date("2026-01-01T10:00:00Z"),
      lastActive: expect.any(Date),
      firstSource: "luma",
      notes: 1,
      places: [
        {
          guest: "gst-jane",
          event: "evt-panel",
          eventName: "The evt-panel",
          startAt: new Date("2027-02-28T18:30:00Z"),
        },
      ],
      bed: true,
      signup: expect.any(Number),
      email: "jane@example.com",
      // The answer everyone gives is left out.
      answers: [{ question: "Why do you want to come?", answer: "To hear the panel." }],
    });
    // Jane asked on Luma before her form arrived, so that's when she first asked.
    expect(jane.since).toEqual(new Date("2026-01-01T10:00:00Z"));
    expect(tom).toMatchObject({ places: [], bed: true, signup: expect.any(Number), answers: [] });
    // The review goes through everyone waiting, for a place or a bed, Priya first, round from Tom to her.
    expect(await reviewOf(id)).toEqual({
      queue: [priya, kim, jane, tom],
      person: priya,
      position: 1,
      previous: tom,
      next: kim,
    });
    expect(await reviewOf(id, tom.key)).toEqual({
      queue: [priya, kim, jane, tom],
      person: tom,
      position: 4,
      previous: jane,
      next: priya,
    });
    // Someone not waiting starts it at the first.
    expect(await reviewOf(id, "s999")).toMatchObject({ person: priya, position: 1 });
    // Staff who don't see supporters have no review.
    expect(await reviewToShow(id, true, jane.key)).toEqual(await reviewOf(id, jane.key));
    expect(await reviewToShow(id, false, jane.key)).toBeNull();
    expect(await placesWaiting(id)).toBe(3);
    // The notification counts the four, Jane once for her place and her bed.
    await countConferenceWaiting(undefined);
    expect(await open()).toEqual([{ conference: id, people: 4 }]);
  });

  it("gives each sign-up of someone's its own place in the queue, with its own address, bed and answers", async () => {
    // Luma holds her place at the panel as pending under each address: she registered under the first before
    // she sent the form, and under the second after.
    const id = await pausecon(
      calendar([
        guest("gst-1", "usr-jane-1", "jane@example.com", "evt-panel", "pending_approval", "2025-06-01T10:00:00Z"),
        guest("gst-2", "usr-jane-2", "jane.s@example.com", "evt-panel", "pending_approval", "2030-01-01T10:00:00Z"),
      ]),
    );
    // Jane signs up for the panel asking for a bed, then again under another address with the same number,
    // without one, so the site links both to her; and Tom asks for a bed alone. All three forms came at once.
    const phone = phoneNumber("+447700900123");
    await signs("Jane Smith", "jane@example.com", ["evt-panel"], true, [{ question: "Why?", answer: "First" }], phone);
    await signs("Jane", "jane.s@example.com", ["evt-panel"], false, [{ question: "Why?", answer: "Second" }], phone);
    await signs("Tom Brown", "tom@example.com", ["evt-lobby"], true);
    await query("UPDATE form_entries SET created_at = '2026-11-01T10:00:00Z'");
    const [first, second, toms] = await query<{ id: number }>("SELECT id::int FROM conference_signups ORDER BY id");
    const waiting = await waitingFor(id);
    // Each is its own, as an event's page lists each guest: her first address asked when she registered on Luma,
    // and her second and Tom when they sent the form, at once, so by which they are.
    expect(waiting.map((one) => one.key)).toEqual([`f${first.id}`, `f${second.id}`, `f${toms.id}`]);
    const [jane, janeAgain] = waiting;
    expect(jane).toMatchObject({
      name: "Jane Smith",
      email: "jane@example.com",
      since: new Date("2025-06-01T10:00:00Z"),
      bed: true,
      signup: first.id,
      answers: [{ answer: "First" }],
      places: [{ guest: "gst-1" }],
    });
    expect(janeAgain).toMatchObject({
      name: "Jane",
      email: "jane.s@example.com",
      since: new Date("2026-11-01T10:00:00Z"),
      bed: false,
      signup: second.id,
      answers: [{ answer: "Second" }],
      places: [{ guest: "gst-2" }],
    });
    expect(janeAgain.supporter).toBe(jane.supporter);
  });

  it("lists someone waiting whom no supporter is linked to yet, as when the import's linking failed, with no history", async () => {
    const id = await pausecon();
    // The import keeps Priya's registration, then fails to link her: the next run would.
    await refuseWrites("supporter_links", "NEW.luma_user_id = 'usr-priya'", "INSERT");
    const priya = guest(
      "gst-priya",
      "usr-priya",
      "priya@example.com",
      "evt-panel",
      "pending_approval",
      "2027-01-02T10:00:00Z",
    );
    await expect(importFromLuma({ events: calendar([priya]) })).rejects.toThrow();
    expect(await waitingFor(id)).toEqual([
      expect.objectContaining({
        key: "uusr-priya",
        supporter: null,
        name: "Priya",
        events: 0,
        firstSeen: null,
        notes: 0,
        places: [expect.objectContaining({ guest: "gst-priya" })],
      }),
    ]);
  });

  it("gives each person where they stand for each big event to come but the conference's own", async () => {
    // Jane is on the march's waitlist under her address, and going under another Luma account, which gave Luma her
    // number; she was at the rally, and registered for the strike and for one since taken off Luma. Priya, on
    // Luma alone, waits for the panel, and has registered for nothing else.
    const at = "2026-01-01T10:00:00Z";
    const guests = [
      guest("gst-march-1", "usr-jane", "jane@example.com", "evt-march", "waitlist", at),
      guest(
        "gst-march-2",
        "usr-jane-2",
        "js@example.com",
        "evt-march",
        "approved",
        "2026-01-02T10:00:00Z",
        "+447700900123",
      ),
      guest("gst-rally", "usr-jane", "jane@example.com", "evt-rally", "approved", at),
      guest("gst-gone", "usr-jane", "jane@example.com", "evt-gone", "approved", at),
      guest("gst-priya", "usr-priya", "priya@example.com", "evt-panel", "pending_approval", "2025-12-30T09:00:00Z"),
    ];
    const strikePlace = guest("gst-strike", "usr-jane", "jane@example.com", "evt-strike", "approved", at);
    /** An event on Luma tagged Big events, or with `tags`, with its guests. */
    const big = (eventId: string, startAt: string, tags = ["Big events", "London"], also: Guest[] = []) =>
      event(eventId, startAt, [...guests, ...also], { tags });
    // Two big events to come, the later one first in the table; one that's been; a local event; the party no one
    // plans around; and the conference's own panel, tagged too.
    const events = (strikeGuests: Guest[]) => [
      event("evt-saturday", "2027-02-27T10:00:00Z", guests),
      event("evt-panel", "2027-02-28T18:30:00Z", guests, { approval: true, tags: ["Big events"] }),
      event("evt-lobby", "2027-03-02T11:00:00Z", guests),
      big("evt-strike", "2027-06-01T12:00:00Z", undefined, strikeGuests),
      big("evt-march", "2027-04-10T12:00:00Z"),
      big("evt-rally", "2026-11-01T12:00:00Z"),
      big("evt-social", "2027-02-01T19:00:00Z", ["London"]),
      big("evt-BU1BvPxeYPQb6cw", "2028-01-01T19:00:00Z"),
    ];
    const id = await pausecon([...events([strikePlace]), big("evt-gone", "2027-05-01T12:00:00Z")]);
    // Jane asks for a bed, giving her number. Then one big event is taken off Luma, and her place at the strike.
    await signs("Jane Smith", "jane@example.com", ["evt-lobby"], true, [], phoneNumber("+447700900123"));
    await importFromLumaLater({ events: events([]) });
    const [priya, jane] = await waitingFor(id);
    const march = { event: "evt-march", eventName: "The evt-march", startAt: new Date("2027-04-10T12:00:00Z") };
    const strike = { event: "evt-strike", eventName: "The evt-strike", startAt: new Date("2027-06-01T12:00:00Z") };
    // Of Jane's two guests at the march, the one going counts.
    expect(jane.bigEvents).toEqual([
      { ...march, status: "approved" },
      { ...strike, status: null },
    ]);
    expect(priya.bigEvents).toEqual([
      { ...march, status: null },
      { ...strike, status: null },
    ]);
  });

  it("notifies those watching a conference of how many wait for a place, and ends it when none do", async () => {
    lumaDecides();
    const sent = await notifications();
    // Jo made it, so watches it; Sam pressed Watch. The admin is on All for events.
    await saveStaffAccount(JO, ["supporters"], "test");
    await saveStaffAccount(SAM, ["supporters"], "test");
    const id = await pausecon();
    await addRow("watchers", { conference_id: id, email: SAM, why: "pressed watch" });
    // A conference with nobody waiting has none.
    await countConferenceWaiting(undefined);
    expect(await open()).toEqual([]);
    const priya = guest(
      "gst-priya",
      "usr-priya",
      "priya@example.com",
      "evt-panel",
      "pending_approval",
      "2027-01-02T10:00:00Z",
    );
    const jane = (status: FlowLumaGuest["approval_status"]) =>
      guest("gst-jane", "usr-jane", "jane@example.com", "evt-panel", status, "2027-01-01T10:00:00Z");
    await importFromLumaLater({ events: calendar([jane("pending_approval"), priya]) });
    await countConferenceWaiting(undefined);
    expect(await open()).toEqual([{ conference: id, people: 2 }]);
    expect(sent).toEqual([
      expect.objectContaining({
        To: toStaff(ADMIN, JO, SAM),
        Subject: `${words.title("PauseCon")} (2)`,
        TextBody: footed(
          `${words.detail}\n\n${words.action}: https://pauseai.uk/staff/outreach/conferences/${id}/review`,
        ),
      }),
    ]);
    // The conference's page shows its strip, in the notification's words, with Watch for whoever's looking; a page
    // about another conference shows none.
    expect(await stripsOf({ kinds: [conferenceWaiting], about: { conference: id } }, JO)).toEqual([
      expect.objectContaining({
        title: words.title("PauseCon"),
        href: `/staff/outreach/conferences/${id}/review`,
        count: 2,
        watch: { about: { conference: id }, watching: true },
      }),
    ]);
    expect(await stripsOf({ kinds: [conferenceWaiting], about: { conference: id + 1 } }, JO)).toEqual([]);
    // The sidebar counts the people, Jo's as they're Jo's.
    expect((await waitingByPart(JO))["outreach/conferences"]).toEqual({ yours: 2, others: 0 });
    // Jane's place is approved on Luma. The sweep counts them again; deciding the last place ends it.
    await importFromLumaLater({ events: calendar([jane("approved"), priya]) });
    await sweepNotifications([conferenceWaiting], undefined);
    expect(await open()).toEqual([{ conference: id, people: 1 }]);
    // One alone has nobody after them; once they're decided, the review has nobody.
    expect(await reviewOf(id)).toMatchObject({ position: 1, previous: null, next: null });
    expect(await decidePlace("pausecon", "gst-priya", "evt-panel", "declined", SAM)).toEqual({ ok: true });
    expect(await open()).toEqual([]);
    expect(await reviewOf(id)).toEqual({ queue: [], person: null, position: 1, previous: null, next: null });
    expect(sent).toHaveLength(1);
  });

  it("decides a place: tells Luma, keeps its status, logs it, and starts whoever decided watching", async () => {
    const told = lumaDecides(["gst-luma-fails"]);
    await saveStaffAccount(JO, ["supporters"], "test");
    await saveStaffAccount(SAM, ["supporters"], "test");
    const at = "2027-01-01T10:00:00Z";
    const id = await pausecon(
      calendar([
        guest("gst-jane", "usr-jane", "jane@example.com", "evt-panel", "pending_approval", at),
        guest("gst-luma-fails", "usr-pat", "pat@example.com", "evt-panel", "pending_approval", at),
      ]),
    );
    expect(await decidePlace("pausecon", "gst-jane", "evt-panel", "approved", SAM)).toEqual({ ok: true });
    expect(told).toEqual([{ event_id: "evt-panel", guest_id: "gst-jane", status: "approved" }]);
    const [jane] = await query("SELECT approval_status FROM luma_guests WHERE id = 'gst-jane'");
    expect(jane).toEqual({ approval_status: "approved" });
    const [logged] = await query("SELECT actor, action, details FROM audit_log ORDER BY id DESC LIMIT 1");
    expect(logged).toEqual({
      actor: SAM,
      action: "decide conference place",
      details: { slug: "pausecon", guest: "gst-jane", event: "evt-panel", decision: "approved" },
    });
    expect((await watchersOf({ conference: id })).map((watcher) => [watcher.email, watcher.why])).toEqual([
      [JO, "created"],
      [SAM, "decided"],
    ]);
    // Decided already, or at another conference's event, or not an event of this one: gone.
    expect(await decidePlace("pausecon", "gst-jane", "evt-panel", "declined", SAM)).toEqual({
      ok: false,
      reason: "gone",
    });
    expect(await decidePlace("other", "gst-luma-fails", "evt-panel", "declined", SAM)).toEqual({
      ok: false,
      reason: "gone",
    });
    // Luma refusing it leaves the place waiting.
    expect(await decidePlace("pausecon", "gst-luma-fails", "evt-panel", "declined", SAM)).toEqual({
      ok: false,
      reason: "luma",
    });
    const [pat] = await query("SELECT approval_status FROM luma_guests WHERE id = 'gst-luma-fails'");
    expect(pat).toEqual({ approval_status: "pending_approval" });
  });
});
