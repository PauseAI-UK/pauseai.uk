import { afterEach, expect, it, vi } from "vitest";
import { addRow, describeWithDatabase, importFromLuma, useTestDatabase } from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import type { FlowLumaGuest } from "@/lib/server/fixtures/flow-luma";
import { sql } from "@/tests/build";
import { watchersOf } from "@/lib/email/watchers.server";
import { query } from "@/lib/server/db.server";
import {
  conferenceAt,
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
  await addRow("luma_events", {
    id,
    name: id,
    url: id,
    start_at: startAt,
    access: more.access ?? "manage",
    removed_at: more.removed ? sql("now()") : null,
  });
}

/** Luma user `user` as a guest of `eventId`, with `status`. */
const guest = (user: string, eventId: string, status: FlowLumaGuest["approval_status"]): FlowLumaGuest => ({
  ...lumaGuest(eventId, { name: user, email: `${user}@example.com`, user }, "2027-01-04T10:00:00Z"),
  approval_status: status,
});

/** Our events on Luma, each by its ID, when it starts and its guests, copied by the import. */
async function calendar(events: [id: string, startAt: string, guests: FlowLumaGuest[]][]) {
  await importFromLuma({ events: events.map(([id, at, guests]) => lumaEvent(id, id, at, null, { guests })) });
}

const PAUSECON = { name: "PauseCon 2027", nights: ["2027-02-26", "2027-02-27"], events: ["evt-saturday", "evt-panel"] };

describeWithDatabase("conferences", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  it("makes one with its slug, nights and events, logs it, and its maker watches it", async () => {
    await addRow("staff_accounts", { email: JO });
    await event("evt-saturday", "2027-02-27T10:00:00Z");
    await event("evt-panel", "2027-02-28T18:30:00Z");
    const made = await createConference("pausecon-2027", PAUSECON, "Jo@PauseAI.uk");
    expect(made).toEqual({ saved: true, id: expect.any(Number) });
    const { id } = made as { id: number };
    expect(await conferenceToEdit(id)).toEqual({
      id,
      slug: "pausecon-2027",
      name: "PauseCon 2027",
      nights: ["2027-02-26", "2027-02-27"],
      events: ["evt-panel", "evt-saturday"],
    });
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
      id: expect.any(Number),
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
    expect(await query("SELECT slug FROM conferences")).toEqual([{ slug: "pausecon" }]);
  });

  it("changes one's name, nights and events, keeping its slug, and logs it; refuses one that's gone", async () => {
    for (const id of ["evt-saturday", "evt-panel", "evt-lobby"]) await event(id, "2027-02-27T10:00:00Z");
    const { id } = (await createConference("pausecon-2027", PAUSECON, JO)) as { id: number };
    const changed = { name: "PauseCon", nights: ["2027-03-01"], events: ["evt-panel", "evt-lobby"] };
    expect(await editConference(id, changed, JO)).toEqual({ saved: true });
    expect(await conferenceToEdit(id)).toEqual({
      id,
      slug: "pausecon-2027",
      name: "PauseCon",
      nights: ["2027-03-01"],
      events: ["evt-lobby", "evt-panel"],
    });
    expect(await logged("edit conference")).toEqual([{ actor: JO, details: { slug: "pausecon-2027", ...changed } }]);
    expect(await editConference(id + 1, changed, JO)).toEqual({ saved: false, reason: "gone" });
  });

  it("shows a conference's events soonest first, each with how many are going and how many wait for approval", async () => {
    const panel = ["usr-jane", "usr-priya"].map((user) => guest(user, "evt-panel", "pending_approval"));
    panel.push(guest("usr-tom", "evt-panel", "approved"));
    // Tom is going to both, and Jane to one while she waits for the other: each is one person.
    const saturday = ["usr-ali", "usr-tom", "usr-jane"].map((user) => guest(user, "evt-saturday", "approved"));
    const elsewhere = [guest("usr-other", "evt-elsewhere", "pending_approval")];
    await calendar([
      ["evt-panel", "2027-02-28T18:30:00Z", [...panel, guest("usr-gone", "evt-panel", "pending_approval")]],
      ["evt-saturday", "2027-02-27T10:00:00Z", saturday],
      ["evt-elsewhere", "2027-02-27T10:00:00Z", elsewhere],
    ]);
    // Then one waiting for the panel left Luma's list.
    await calendar([["evt-panel", "2027-02-28T18:30:00Z", panel]]);
    const { id } = (await createConference("pausecon-2027", PAUSECON, JO)) as { id: number };
    const page = (await conferencePage(id))!;
    expect(page).toMatchObject({ slug: "pausecon-2027", name: "PauseCon 2027", nights: PAUSECON.nights });
    expect(page.events.map((one) => [one.id, one.going, one.pending])).toEqual([
      ["evt-saturday", 3, 0],
      ["evt-panel", 1, 2],
    ]);
    // An event's hosts' emails are the events list's search's alone.
    expect(page.events[0]).not.toHaveProperty("hostEmails");
    expect(await conferencePage(id + 1)).toBeUndefined();
    // An address names it by its ID, and one that isn't an ID names none.
    expect((await conferenceAt(String(id)))!.name).toBe("PauseCon 2027");
    expect(await conferenceAt("pausecon-2027")).toBeUndefined();
  });

  it("lists every conference: first one with no events yet, then the one whose events start latest", async () => {
    // Ali is going to both of 2027's days; Tom to one; Jane waits for one; someone declined or removed isn't counted.
    const saturday = [
      guest("usr-ali", "evt-saturday", "approved"),
      guest("usr-tom", "evt-saturday", "approved"),
      guest("usr-no", "evt-saturday", "declined"),
    ];
    const panel = [guest("usr-ali", "evt-panel", "approved"), guest("usr-jane", "evt-panel", "pending_approval")];
    await calendar([
      ["evt-2026", "2026-02-27T10:00:00Z", []],
      ["evt-saturday", "2027-02-27T10:00:00Z", saturday],
      ["evt-panel", "2027-02-28T18:30:00Z", [...panel, guest("usr-gone", "evt-panel", "approved")]],
    ]);
    await calendar([["evt-panel", "2027-02-28T18:30:00Z", panel]]);
    await createConference("pausecon-2026", { name: "PauseCon 2026", nights: [], events: ["evt-2026"] }, JO);
    await createConference("pausecon-2027", PAUSECON, JO);
    await createConference("pausecon-2028", { name: "PauseCon 2028", nights: [], events: [] }, JO);
    expect(await listConferences()).toEqual([
      {
        id: expect.any(Number),
        slug: "pausecon-2028",
        name: "PauseCon 2028",
        nights: 0,
        events: [],
        signedUp: 0,
        placesWaiting: 0,
        bedsWaiting: 0,
      },
      {
        id: expect.any(Number),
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
        id: expect.any(Number),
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
