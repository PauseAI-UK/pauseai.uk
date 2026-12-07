import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { stripsOf, sweepNotifications, waitingByPage } from "@/lib/email/notify.server";
import { watchersOf } from "@/lib/email/watchers.server";
import { query } from "@/lib/server/db.server";
import { refreshSupportersList } from "@/lib/supporters/facts.server";
import { phoneNumber } from "@/lib/phone";
import { linkSupporters } from "@/lib/supporters/records.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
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

/** One of our events on Luma, the panel's places needing approval. */
async function event(id: string, startAt: string, approval = false) {
  await query(
    `INSERT INTO luma_events (id, name, url, start_at, access, require_approval)
     VALUES ($1, 'The ' || $1, 'page-' || $1, $2, 'manage', $3)`,
    [id, startAt, approval],
  );
}

/** PauseCon, of a Saturday, the panel and the lobby, made by Jo, who so watches it: its ID. */
async function pausecon(): Promise<number> {
  await event("evt-saturday", "2027-02-27T10:00:00Z");
  await event("evt-panel", "2027-02-28T18:30:00Z", true);
  await event("evt-lobby", "2027-03-02T11:00:00Z");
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

/** A guest on Luma, as the import keeps them: their user, at `event`, with a status, registered `at`. */
async function guest(
  id: string,
  user: string,
  email: string,
  event: string,
  status: string,
  at: string,
  removed = false,
) {
  await query(
    `INSERT INTO luma_people (user_id, email, name) VALUES ($1, $2, initcap(split_part($2, '@', 1)))
     ON CONFLICT (user_id) DO NOTHING`,
    [user, email],
  );
  await query(
    `INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at, removed_at)
     VALUES ($1, $2, $3, $4, $5, CASE WHEN $6 THEN now() END)`,
    [id, event, user, status, at, removed],
  );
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
    const id = await pausecon();
    // Jane asks by the form for the panel and a bed; Luma holds her place as pending.
    await signs("Jane Smith", "jane@example.com", ["evt-saturday", "evt-panel"], true, [
      { question: "Are you 18 or over?", answer: "Yes", fixed: true },
      { question: "Why do you want to come?", answer: "To hear the panel." },
    ]);
    await guest("gst-jane-sat", "usr-jane", "jane@example.com", "evt-saturday", "approved", "2026-01-01T10:00:00Z");
    await guest("gst-jane", "usr-jane", "jane@example.com", "evt-panel", "pending_approval", "2026-01-01T10:00:00Z");
    // Tom asks for a bed alone.
    await signs("Tom Brown", "tom@example.com", ["evt-lobby"], true);
    // Ali comes to the lobby, wanting nothing staff decide.
    await signs("Ali Khan", "ali@example.com", ["evt-lobby"], false);
    // Kim's pending under one Luma account, and going under another with the same address: each account is its
    // own registration, so the pending one waits. Lee's pending was taken off Luma.
    await guest("gst-kim-1", "usr-kim-1", "kim@example.com", "evt-panel", "pending_approval", "2025-12-31T10:00:00Z");
    await guest("gst-lee", "usr-lee", "lee@example.com", "evt-panel", "pending_approval", "2025-12-31T10:00:00Z", true);
    await linkSupporters();
    await guest("gst-kim-2", "usr-kim-2", "kim@example.com", "evt-panel", "approved", "2026-01-02T10:00:00Z");
    await query(
      `INSERT INTO luma_people (user_id, email) VALUES ('usr-kim-2', 'kim@example.com') ON CONFLICT DO NOTHING`,
    );
    await linkSupporters();
    // Priya registers for the panel on Luma alone, and the site hasn't linked her to a supporter yet.
    await guest("gst-priya", "usr-priya", "priya@example.com", "evt-panel", "pending_approval", "2025-12-30T09:00:00Z");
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
      supporter: null,
      name: "Priya",
      email: "priya@example.com",
      since: new Date("2025-12-30T09:00:00Z"),
      events: 0,
      letters: 0,
      member: false,
      firstSeen: null,
      lastActive: null,
      firstSource: null,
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
    const id = await pausecon();
    // Jane signs up for the panel asking for a bed, then again under another address with the same number,
    // without one, so the site links both to her; and Tom asks for a bed alone. All three forms came at once.
    const phone = phoneNumber("+447700900123");
    await signs("Jane Smith", "jane@example.com", ["evt-panel"], true, [{ question: "Why?", answer: "First" }], phone);
    await signs("Jane", "jane.s@example.com", ["evt-panel"], false, [{ question: "Why?", answer: "Second" }], phone);
    await signs("Tom Brown", "tom@example.com", ["evt-lobby"], true);
    await query("UPDATE form_entries SET created_at = '2026-11-01T10:00:00Z'");
    // Luma holds her place at the panel as pending under each address: she registered under the first before
    // she sent the form, and under the second after.
    await guest("gst-1", "usr-jane-1", "jane@example.com", "evt-panel", "pending_approval", "2025-06-01T10:00:00Z");
    await guest("gst-2", "usr-jane-2", "jane.s@example.com", "evt-panel", "pending_approval", "2030-01-01T10:00:00Z");
    await linkSupporters();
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

  it("gives each person where they stand for each big event to come but the conference's own", async () => {
    const id = await pausecon();
    /** An event on Luma tagged Big events, or with `tags`, taken off Luma if `removed`. */
    const big = (eventId: string, startAt: string, tags = ["Big events", "London"], removed = false) =>
      query(
        `INSERT INTO luma_events (id, name, url, start_at, access, tags, removed_at)
         VALUES ($1, 'The ' || $1, 'page-' || $1, $2, 'manage', $3, CASE WHEN $4 THEN now() END)`,
        [eventId, startAt, tags, removed],
      );
    // Two big events to come, the later one first in the table; one that's been; one taken off Luma; a local
    // event; the party no one plans around; and the conference's own panel, tagged too.
    await big("evt-strike", "2027-06-01T12:00:00Z");
    await big("evt-march", "2027-04-10T12:00:00Z");
    await big("evt-rally", "2026-11-01T12:00:00Z");
    await big("evt-gone", "2027-05-01T12:00:00Z", undefined, true);
    await big("evt-social", "2027-02-01T19:00:00Z", ["London"]);
    await big("evt-BU1BvPxeYPQb6cw", "2028-01-01T19:00:00Z");
    await query(`UPDATE luma_events SET tags = '{Big events}' WHERE id = 'evt-panel'`);
    // Jane asks for a bed, and is on the march's waitlist under her address, and going under another Luma account
    // linked to her supporter by her number; she was at the rally, and registered for the one taken off Luma.
    const phone = phoneNumber("+447700900123");
    await signs("Jane Smith", "jane@example.com", ["evt-lobby"], true, [], phone);
    await guest("gst-march-1", "usr-jane", "jane@example.com", "evt-march", "waitlist", "2026-01-01T10:00:00Z");
    await linkSupporters();
    await query(`INSERT INTO luma_people (user_id, email, name) VALUES ('usr-jane-2', 'js@example.com', 'Jane')`);
    await query(
      `INSERT INTO supporter_links (supporter_id, luma_user_id, matched_by, matched_value)
       SELECT supporter_id, 'usr-jane-2', 'phone', '+447700900123' FROM supporter_links WHERE form_entry_id IS NOT NULL`,
    );
    await guest("gst-march-2", "usr-jane-2", "js@example.com", "evt-march", "approved", "2026-01-02T10:00:00Z");
    await guest("gst-rally", "usr-jane", "jane@example.com", "evt-rally", "approved", "2026-01-01T10:00:00Z");
    await guest("gst-gone", "usr-jane", "jane@example.com", "evt-gone", "approved", "2026-01-01T10:00:00Z");
    // Her place at the strike was taken off Luma.
    await guest("gst-strike", "usr-jane", "jane@example.com", "evt-strike", "approved", "2026-01-01T10:00:00Z", true);
    // Priya, on Luma alone, waits for the panel, and has registered for nothing else.
    await guest("gst-priya", "usr-priya", "priya@example.com", "evt-panel", "pending_approval", "2025-12-30T09:00:00Z");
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
    await query("INSERT INTO watchers (conference_id, email, why) VALUES ($1, $2, 'pressed watch')", [id, SAM]);
    // A conference with nobody waiting has none.
    await countConferenceWaiting(undefined);
    expect(await open()).toEqual([]);
    await guest("gst-jane", "usr-jane", "jane@example.com", "evt-panel", "pending_approval", "2027-01-01T10:00:00Z");
    await guest("gst-priya", "usr-priya", "priya@example.com", "evt-panel", "pending_approval", "2027-01-02T10:00:00Z");
    await countConferenceWaiting(undefined);
    expect(await open()).toEqual([{ conference: id, people: 2 }]);
    expect(sent).toEqual([
      expect.objectContaining({
        To: toStaff(ADMIN, JO, SAM),
        Subject: `${words.title("PauseCon")} (2)`,
        TextBody: footed(`${words.detail}\n\n${words.action}: https://pauseai.uk/staff/conferences/pausecon/review`),
      }),
    ]);
    // The conference's page shows its strip, in the notification's words, with Watch for whoever's looking; a page
    // about another conference shows none.
    expect(await stripsOf({ kinds: [conferenceWaiting], about: { conference: id } }, JO)).toEqual([
      expect.objectContaining({
        title: words.title("PauseCon"),
        href: "/staff/conferences/pausecon/review",
        count: 2,
        watch: { about: { conference: id }, watching: true },
      }),
    ]);
    expect(await stripsOf({ kinds: [conferenceWaiting], about: { conference: id + 1 } }, JO)).toEqual([]);
    // The sidebar counts the people, Jo's as they're Jo's.
    expect((await waitingByPage(JO)).conferences).toEqual({ yours: 2, others: 0 });
    // The sweep counts them again; deciding the last place ends it.
    await query("UPDATE luma_guests SET approval_status = 'approved' WHERE id = 'gst-jane'");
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
    const id = await pausecon();
    await guest("gst-jane", "usr-jane", "jane@example.com", "evt-panel", "pending_approval", "2027-01-01T10:00:00Z");
    await guest(
      "gst-luma-fails",
      "usr-pat",
      "pat@example.com",
      "evt-panel",
      "pending_approval",
      "2027-01-01T10:00:00Z",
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
