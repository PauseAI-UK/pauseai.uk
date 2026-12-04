import { afterEach, expect, it, vi } from "vitest";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { watchersOf } from "@/lib/email/watchers.server";
import { query } from "@/lib/server/db.server";
import {
  conferencePage,
  conferenceToEdit,
  createConference,
  editConference,
  eventsToChoose,
  listConferences,
} from "./records.server";

const JO = "jo@pauseai.uk";
const logged = (action: string) =>
  query("SELECT actor, details FROM audit_log WHERE action = $1 ORDER BY id", [action]);

/** One of our events on Luma, starting at `startAt`; `more` are any other columns. */
async function event(id: string, startAt: string, more: { access?: string; removed?: boolean } = {}) {
  await query(
    `INSERT INTO luma_events (id, name, url, start_at, access, removed_at)
     VALUES ($1, $1, $1, $2, $3, CASE WHEN $4 THEN now() END)`,
    [id, startAt, more.access ?? "manage", more.removed ?? false],
  );
}

/** Luma user `id` a guest of `eventId` with `status`, still listed unless `removed`. */
async function guest(id: string, eventId: string, status: string, removed = false) {
  await query("INSERT INTO luma_people (user_id, email) VALUES ($1, $2) ON CONFLICT DO NOTHING", [
    id,
    `${id}@example.com`,
  ]);
  await query(
    `INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at, removed_at)
     VALUES ($1, $2, $3, $4, '2027-01-04T10:00:00Z', CASE WHEN $5 THEN now() END)`,
    [`gst-${id}-${eventId}`, eventId, id, status, removed],
  );
}

const PAUSECON = { name: "PauseCon 2027", nights: ["2027-02-26", "2027-02-27"], events: ["evt-saturday", "evt-panel"] };

describeWithDatabase("conferences", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  it("makes one with its slug, nights and events, logs it, and its maker watches it", async () => {
    await query("INSERT INTO staff_accounts (email, added_by) VALUES ($1, 'test')", [JO]);
    await event("evt-saturday", "2027-02-27T10:00:00Z");
    await event("evt-panel", "2027-02-28T18:30:00Z");
    expect(await createConference("pausecon-2027", PAUSECON, "Jo@PauseAI.uk")).toEqual({ saved: true });
    expect(await conferenceToEdit("pausecon-2027")).toEqual({
      slug: "pausecon-2027",
      name: "PauseCon 2027",
      nights: ["2027-02-26", "2027-02-27"],
      events: ["evt-panel", "evt-saturday"],
    });
    const { id } = (await conferencePage("pausecon-2027"))!;
    expect((await watchersOf({ conference: id })).map((watcher) => [watcher.email, watcher.why])).toEqual([
      [JO, "created"],
    ]);
    expect(await logged("add conference")).toEqual([
      { actor: "Jo@PauseAI.uk", details: { slug: "pausecon-2027", ...PAUSECON } },
    ]);
    expect(await query("SELECT created_by FROM conferences")).toEqual([{ created_by: JO }]);
  });

  it("refuses a slug another conference has, and throws on an event the import doesn't have", async () => {
    expect(await createConference("pausecon", { name: "PauseCon", nights: [], events: [] }, JO)).toEqual({
      saved: true,
    });
    expect(await createConference("pausecon", { name: "Another", nights: [], events: [] }, JO)).toEqual({
      saved: false,
      reason: "slug-taken",
    });
    await expect(
      createConference("other", { name: "Other", nights: [], events: ["evt-unknown"] }, JO),
    ).rejects.toThrow();
    // Neither left anything behind.
    expect((await listConferences()).map((conference) => conference.name)).toEqual(["PauseCon"]);
    expect(await conferenceToEdit("other")).toBeUndefined();
  });

  it("changes one's name, nights and events, keeping its slug, and logs it; refuses one that's gone", async () => {
    for (const id of ["evt-saturday", "evt-panel", "evt-lobby"]) await event(id, "2027-02-27T10:00:00Z");
    await createConference("pausecon-2027", PAUSECON, JO);
    const changed = { name: "PauseCon", nights: ["2027-03-01"], events: ["evt-panel", "evt-lobby"] };
    expect(await editConference("pausecon-2027", changed, JO)).toEqual({ saved: true });
    expect(await conferenceToEdit("pausecon-2027")).toEqual({
      slug: "pausecon-2027",
      name: "PauseCon",
      nights: ["2027-03-01"],
      events: ["evt-lobby", "evt-panel"],
    });
    expect(await logged("edit conference")).toEqual([{ actor: JO, details: { slug: "pausecon-2027", ...changed } }]);
    expect(await editConference("gone", changed, JO)).toEqual({ saved: false, reason: "gone" });
  });

  it("shows a conference's events soonest first, each with how many are going and how many wait for approval", async () => {
    await event("evt-panel", "2027-02-28T18:30:00Z");
    await event("evt-saturday", "2027-02-27T10:00:00Z");
    await event("evt-elsewhere", "2027-02-27T10:00:00Z");
    await guest("usr-jane", "evt-panel", "pending_approval");
    await guest("usr-priya", "evt-panel", "pending_approval");
    await guest("usr-gone", "evt-panel", "pending_approval", true);
    await guest("usr-tom", "evt-panel", "approved");
    await guest("usr-ali", "evt-saturday", "approved");
    // Tom is going to both, and Jane to one while she waits for the other: each is one person.
    await guest("usr-tom", "evt-saturday", "approved");
    await guest("usr-jane", "evt-saturday", "approved");
    await guest("usr-other", "evt-elsewhere", "pending_approval");
    await createConference("pausecon-2027", PAUSECON, JO);
    const page = (await conferencePage("pausecon-2027"))!;
    expect(page).toMatchObject({ slug: "pausecon-2027", name: "PauseCon 2027", nights: PAUSECON.nights });
    expect(page.events.map((one) => [one.id, one.going, one.pending])).toEqual([
      ["evt-saturday", 3, 0],
      ["evt-panel", 1, 2],
    ]);
    // An event's hosts' emails are the events list's search's alone.
    expect(page.events[0]).not.toHaveProperty("hostEmails");
    expect(await conferencePage("unknown")).toBeUndefined();
  });

  it("lists every conference: first one with no events yet, then the one whose events start latest", async () => {
    await event("evt-2026", "2026-02-27T10:00:00Z");
    await event("evt-saturday", "2027-02-27T10:00:00Z");
    await event("evt-panel", "2027-02-28T18:30:00Z");
    await createConference("pausecon-2026", { name: "PauseCon 2026", nights: [], events: ["evt-2026"] }, JO);
    await createConference("pausecon-2027", PAUSECON, JO);
    await createConference("pausecon-2028", { name: "PauseCon 2028", nights: [], events: [] }, JO);
    // Ali is going to both of 2027's days; Tom to one; Jane waits for one; someone declined or removed isn't counted.
    await guest("usr-ali", "evt-saturday", "approved");
    await guest("usr-ali", "evt-panel", "approved");
    await guest("usr-tom", "evt-saturday", "approved");
    await guest("usr-jane", "evt-panel", "pending_approval");
    await guest("usr-gone", "evt-panel", "approved", true);
    await guest("usr-no", "evt-saturday", "declined");
    expect(await listConferences()).toEqual([
      {
        slug: "pausecon-2028",
        name: "PauseCon 2028",
        nights: 0,
        events: [],
        signedUp: 0,
        placesWaiting: 0,
        bedsWaiting: 0,
      },
      {
        slug: "pausecon-2027",
        name: "PauseCon 2027",
        nights: 2,
        events: [
          { id: "evt-saturday", startAt: new Date("2027-02-27T10:00:00Z"), going: 2 },
          { id: "evt-panel", startAt: new Date("2027-02-28T18:30:00Z"), going: 1 },
        ],
        // Ali and Tom are going and Jane waits for a place at the panel, so three have signed up on Luma, though
        // nobody has sent its form.
        signedUp: 3,
        placesWaiting: 1,
        bedsWaiting: 0,
      },
      {
        slug: "pausecon-2026",
        name: "PauseCon 2026",
        nights: 0,
        events: [{ id: "evt-2026", startAt: new Date("2026-02-27T10:00:00Z"), going: 0 }],
        signedUp: 0,
        placesWaiting: 0,
        bedsWaiting: 0,
      },
    ]);
  });

  it("offers a form our events still to come, and those the conference has already", async () => {
    vi.stubEnv("FIXTURE_NOW", "2027-01-04T12:00:00Z");
    await event("evt-past", "2026-11-01T10:00:00Z");
    await event("evt-past-chosen", "2026-11-02T10:00:00Z");
    await event("evt-saturday", "2027-02-27T10:00:00Z");
    await event("evt-removed", "2027-02-27T10:00:00Z", { removed: true });
    await event("evt-theirs", "2027-02-27T10:00:00Z", { access: "view" });
    expect(await eventsToChoose()).toEqual([
      { id: "evt-saturday", name: "evt-saturday", startAt: new Date("2027-02-27T10:00:00Z") },
    ]);
    expect((await eventsToChoose(["evt-past-chosen", "evt-theirs"])).map((one) => one.id)).toEqual([
      "evt-past-chosen",
      "evt-saturday",
    ]);
  });
});
