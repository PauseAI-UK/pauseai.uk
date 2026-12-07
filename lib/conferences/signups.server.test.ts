import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { emailProblems } from "@/lib/email/copy";
import { phoneNumber } from "@/lib/phone";
import { query } from "@/lib/server/db.server";
import { inRun } from "@/lib/server/run-store.server";
import { RETRY_REGISTERING_FOR } from "@/lib/supporters/forms";
import { linkSupporters } from "@/lib/supporters/records.server";
import { addRow, addRows, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { sql } from "@/tests/build";
import { server } from "@/tests/fixtures/msw";
import { notifications } from "@/tests/notifications";
import { createConference } from "./records.server";
import { conferenceEmailsCopy, conferenceProblems } from "./sent-copy";
import { conferenceForSignup, listSignups, signUp, signupCounts, signupsOf, signupsToShow } from "./signups.server";
import { placesWaiting } from "./waiting.server";
import { signupEventLinks, type NewSignup, type SignupConference } from "./signups";

const ADD = "https://public-api.luma.com/v1/events/guests/add";
const FORM = "pausecon-london-2027";

/** One of our events on Luma, starting at `startAt`: `more` are any other columns. */
async function event(id: string, startAt: string, more: { approval?: boolean; removed?: boolean } = {}) {
  await addRow("luma_events", {
    id,
    name: `The ${id}`,
    url: `page-${id}`,
    start_at: startAt,
    require_approval: more.approval ?? false,
    removed_at: more.removed ? sql("now()") : null,
  });
}

/** A conference of three days, the panel's places needing approval, and an event since taken off Luma. */
async function pausecon(): Promise<SignupConference> {
  await event("evt-saturday", "2027-02-27T10:00:00Z");
  await event("evt-panel", "2027-02-28T18:30:00Z", { approval: true });
  await event("evt-lobby", "2027-03-02T11:00:00Z");
  await event("evt-cancelled", "2027-03-03T11:00:00Z", { removed: true });
  await createConference(
    "pausecon",
    {
      name: "PauseCon",
      nights: ["2027-02-26", "2027-02-27"],
      events: ["evt-lobby", "evt-saturday", "evt-panel", "evt-cancelled"],
    },
    "jo@pauseai.uk",
  );
  return (await conferenceForSignup("pausecon"))!;
}

const jane = (more: Partial<NewSignup> = {}): NewSignup => ({
  name: "Jane Smith",
  email: "jane.smith@example.com",
  phone: phoneNumber("07700 900123"),
  postcode: "SW1A 1AA",
  addressFirstLine: "1 High Street",
  consent: true,
  utmSource: "nl",
  events: ["evt-saturday", "evt-panel"],
  bed: true,
  answers: [{ question: "Are you 18 or over?", answer: "Yes" }],
  ...more,
});

/** Each call to add a guest, as Luma got it: the event, and who. */
function lumaAdds(fails: string[] = []) {
  const added: { event: string; email: string }[] = [];
  server.use(
    http.post(ADD, async ({ request }) => {
      const body = (await request.json()) as { event_id: string; guests: { email: string }[] };
      added.push({ event: body.event_id, email: body.guests[0].email });
      return fails.includes(body.event_id) ? new HttpResponse("Down", { status: 500 }) : HttpResponse.json({});
    }),
  );
  return added;
}

/** The sign-ups kept, each with its entry and what Luma said for each event. */
const kept = () =>
  query(
    `SELECT f.form, f.name, f.email, f.phone, f.address_first_line AS "addressFirstLine", f.postcode, f.contact_consent AS consent, f.utm_source AS "utmSource",
       s.bed, s.answers,
       (SELECT json_object_agg(l.event_id, l.status) FROM form_entry_luma l WHERE l.entry_id = f.id) AS luma
     FROM conference_signups s JOIN form_entries f ON f.id = s.entry_id ORDER BY s.id`,
  );

beforeEach(() => {
  vi.stubEnv("LUMA_API_KEY", "key");
  vi.stubEnv("FIXTURE_NOW", "2027-01-04T19:02:00.000Z");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describeWithDatabase("signing up for a conference", () => {
  useTestDatabase();

  it("gives a conference's events still on Luma, soonest first, and nothing for no conference", async () => {
    const conference = await pausecon();
    expect(conference).toEqual({
      id: expect.any(Number),
      slug: "pausecon",
      name: "PauseCon",
      events: [
        {
          id: "evt-saturday",
          name: "The evt-saturday",
          url: "https://luma.com/page-evt-saturday",
          startAt: new Date("2027-02-27T10:00:00Z"),
          requireApproval: false,
        },
        expect.objectContaining({ id: "evt-panel", requireApproval: true }),
        expect.objectContaining({ id: "evt-lobby" }),
      ],
    });
    expect(await conferenceForSignup("no-such")).toBeUndefined();
  });

  it("registers them on Luma for the events they ticked, keeps the sign-up, and emails that their request has come", async () => {
    const sent = await notifications();
    const added = lumaAdds();
    const conference = await pausecon();
    // An event that isn't the conference's is left out.
    const result = await signUp(conference, FORM, jane({ events: ["evt-panel", "evt-saturday", "evt-elsewhere"] }));
    expect(result).toEqual({
      ok: true,
      days: [
        { event: "evt-saturday", status: "registered" },
        { event: "evt-panel", status: "pending" },
      ],
      waiting: true,
    });
    expect(added.sort((a, b) => a.event.localeCompare(b.event))).toEqual([
      { event: "evt-panel", email: "jane.smith@example.com" },
      { event: "evt-saturday", email: "jane.smith@example.com" },
    ]);
    expect(await kept()).toEqual([
      {
        form: FORM,
        name: "Jane Smith",
        email: "jane.smith@example.com",
        phone: "+447700900123",
        addressFirstLine: "1 High Street",
        postcode: "SW1A 1AA",
        consent: true,
        utmSource: "nl",
        bed: "waiting",
        answers: [{ form: "signup", at: "2027-01-04T19:02:00.000Z", question: "Are you 18 or over?", answer: "Yes" }],
        luma: { "evt-saturday": "added", "evt-panel": "added" },
      },
    ]);
    expect(sent).toEqual([
      expect.objectContaining({
        // From our own address, where a reply reaches someone.
        From: "PauseAI UK <hello@pauseai.uk>",
        To: "jane.smith@example.com",
        Subject: conferenceEmailsCopy.requestReceived.subject("PauseCon"),
        TextBody: conferenceEmailsCopy.requestReceived.body({
          name: "Jane Smith",
          conference: "PauseCon",
          asked: { bed: true, events: ["The evt-panel"] },
        }),
      }),
    ]);
    expect(sent[0].TextBody).toContain("accommodation and a place at The evt-panel");
    expect(await query("SELECT purpose, address FROM email_sends")).toEqual([
      { purpose: "conference-notice", address: "jane.smith@example.com" },
    ]);
  });

  it("sends no email to someone who asked for nothing staff decide", async () => {
    const sent = await notifications();
    lumaAdds();
    const conference = await pausecon();
    const result = await signUp(conference, FORM, jane({ events: ["evt-lobby"], bed: false, answers: [] }));
    expect(result).toEqual({ ok: true, days: [{ event: "evt-lobby", status: "registered" }], waiting: false });
    expect(sent).toEqual([]);
    expect(await kept()).toEqual([expect.objectContaining({ bed: null, answers: [], luma: { "evt-lobby": "added" } })]);
  });

  it("says a place alone in the email to someone who asked for no bed", async () => {
    const sent = await notifications();
    lumaAdds();
    await signUp(await pausecon(), FORM, jane({ bed: false }));
    expect(sent[0].TextBody).toContain("You asked for a place at The evt-panel.");
  });

  it("keeps the sign-up when Luma fails for a day, and says the day is still to register", async () => {
    const sent = await notifications();
    lumaAdds(["evt-panel"]);
    const conference = await pausecon();
    const result = await signUp(conference, FORM, jane({ bed: false }));
    // The panel never reached Luma, so there's no request to say has come.
    expect(result).toEqual({
      ok: true,
      days: [
        { event: "evt-saturday", status: "registered" },
        { event: "evt-panel", status: "retrying" },
      ],
      waiting: false,
    });
    expect(sent).toEqual([]);
    expect(await kept()).toEqual([
      expect.objectContaining({ luma: { "evt-saturday": "added", "evt-panel": "failed" } }),
    ]);
  });

  it("keeps the sign-up and reports it when Luma's key isn't set", async () => {
    vi.stubEnv("LUMA_API_KEY", "");
    const conference = await pausecon();
    await inRun(async (run) => {
      const result = await signUp(conference, FORM, jane({ events: ["evt-saturday"], bed: false }));
      expect(result).toEqual({ ok: true, days: [{ event: "evt-saturday", status: "not-registered" }], waiting: false });
      expect(run.problems.map((p) => p.what)).toEqual([conferenceProblems.lumaNotConfigured().what]);
    });
    expect(await kept()).toEqual([expect.objectContaining({ luma: { "evt-saturday": "not-configured" } })]);
  });

  it("refuses someone who has signed up already, by their email, without asking Luma again", async () => {
    await notifications();
    const conference = await pausecon();
    const added = lumaAdds();
    expect(await signUp(conference, FORM, jane())).toMatchObject({ ok: true });
    const again = jane({ email: " Jane.Smith@Example.com", events: ["evt-lobby"] });
    expect(await signUp(conference, FORM, again)).toEqual({ ok: false, reason: "already" });
    expect(added).toHaveLength(2);
    expect(await kept()).toHaveLength(1);
  });

  it("keeps one sign-up of two sent at the same moment", async () => {
    await notifications();
    const conference = await pausecon();
    // Luma answers neither send until both have asked it for every event: each is then past the check that
    // refuses an email signed up already, so it's as the sign-up is kept that the second is told apart.
    const calls = jane().events.length * 2;
    let asked = 0;
    let answer = () => {};
    const bothAsked = new Promise<void>((resolve) => (answer = resolve));
    server.use(
      http.post(ADD, async () => {
        asked += 1;
        if (asked === calls) answer();
        await bothAsked;
        return HttpResponse.json({});
      }),
    );
    const results = await Promise.all([signUp(conference, FORM, jane()), signUp(conference, FORM, jane())]);
    expect(results.map((result) => result.ok).sort()).toEqual([false, true]);
    expect(await kept()).toHaveLength(1);
  });

  it("reports an email that fails, rather than failing the sign-up", async () => {
    lumaAdds();
    const conference = await pausecon();
    server.use(http.post("https://api.postmarkapp.com/email", () => HttpResponse.error()));
    await inRun(async (run) => {
      expect(await signUp(conference, FORM, jane())).toMatchObject({ ok: true, waiting: true });
      expect(run.problems.map((p) => p.what)).toContain(
        emailProblems.sendFailed({ purpose: "conference-notice" }).what,
      );
    });
    expect(await kept()).toHaveLength(1);
  });

  it("says a day Luma failed for is still to register until the import stops trying, then not registered", async () => {
    await notifications();
    lumaAdds(["evt-lobby"]);
    const conference = await pausecon();
    await signUp(conference, FORM, jane({ events: ["evt-lobby"], bed: false }));
    const lobby = async () => (await listSignups(conference.id)).signups[0].events["evt-lobby"];
    expect(await lobby()).toEqual({ from: "form", status: "retrying" });
    await query(`UPDATE form_entries SET created_at = now() - $1::interval`, [RETRY_REGISTERING_FOR]);
    expect(await lobby()).toEqual({ from: "form", status: "not-registered" });
  });

  it("lists a conference's sign-ups, newest first, each with where they stand for its events", async () => {
    await notifications();
    lumaAdds(["evt-lobby"]);
    const conference = await pausecon();
    await signUp(conference, FORM, jane({ events: ["evt-saturday", "evt-panel", "evt-lobby"] }));
    await query("UPDATE form_entries SET created_at = now() - interval '1 day'");
    await signUp(
      conference,
      FORM,
      jane({ name: "Ali Khan", email: "ali@example.com", phone: null, events: ["evt-lobby"], bed: false }),
    );
    // The import has copied Jane's Saturday, and her panel place, approved since. She has registered for the
    // lobby on Luma herself, at another address of hers, where she's declined, and at her own, where she's going;
    // and at that other address, for the Saturday too, where she's going.
    await addRows(
      "luma_people",
      { user_id: "usr-jane", email: "jane.smith@example.com" },
      { user_id: "usr-jane-2", email: "j.smith@example.com" },
    );
    const now = sql("now()");
    await addRows(
      "luma_guests",
      { id: "gst-1", event_id: "evt-saturday", user_id: "usr-jane", registered_at: now, removed_at: null },
      { id: "gst-2", event_id: "evt-panel", user_id: "usr-jane", registered_at: now, removed_at: null },
      { id: "gst-3", event_id: "evt-lobby", user_id: "usr-jane", registered_at: now, removed_at: null },
      {
        id: "gst-4",
        event_id: "evt-lobby",
        user_id: "usr-jane-2",
        approval_status: "declined",
        registered_at: now,
        removed_at: null,
      },
      { id: "gst-5", event_id: "evt-cancelled", user_id: "usr-jane", registered_at: now, removed_at: now },
      {
        id: "gst-7",
        event_id: "evt-saturday",
        user_id: "usr-jane-2",
        registered_at: "2026-06-01T10:00:00Z",
        removed_at: null,
      },
    );
    await linkSupporters();
    await query(
      `UPDATE supporter_links SET supporter_id = (SELECT supporter_id FROM supporter_links WHERE luma_user_id = 'usr-jane')
       WHERE luma_user_id = 'usr-jane-2'`,
    );
    await query(
      "UPDATE conference_signups SET bed = 'approved', bed_decided_by = 'jo@pauseai.uk', bed_decided_at = now(), nights = '{2027-02-27,2027-02-26}' WHERE bed = 'waiting'",
    );

    // Lee registered for the Saturday on Luma alone, and the site hasn't linked him to a supporter yet.
    await addRow("luma_people", { user_id: "usr-lee", email: "lee@example.com", name: "Lee Chen" });
    await addRow("luma_guests", {
      id: "gst-6",
      event_id: "evt-saturday",
      user_id: "usr-lee",
      registered_at: "2026-01-01T10:00:00Z",
    });

    // The band counts them, a row each registration: Ali's and Jane's sign-ups, Jane's other address, which is going
    // to the Saturday, and Lee. Jane's bed is approved, and her panel place too, so nothing waits.
    expect(await signupCounts(conference.id)).toEqual({ signedUp: 4, beds: 0 });
    const listed = await listSignups(conference.id);
    expect(listed).toMatchObject({ total: 4, page: 1, pages: 1, pageSize: 100, sort: { key: "at", dir: "desc" } });
    const [ali, janes, janesOther, lee] = listed.signups;
    expect(lee).toEqual({
      key: "uusr-lee",
      supporter: null,
      signup: null,
      name: "Lee Chen",
      email: "lee@example.com",
      at: new Date("2026-01-01T10:00:00Z"),
      events: { "evt-saturday": { from: "luma", status: "approved" } },
      bed: null,
      nights: null,
    });
    expect(ali).toEqual({
      key: expect.stringMatching(/^f\d+$/),
      supporter: expect.any(Number),
      signup: expect.any(Number),
      name: "Ali Khan",
      email: "ali@example.com",
      at: expect.any(Date),
      events: { "evt-lobby": { from: "form", status: "retrying" } },
      bed: null,
      nights: null,
    });
    // Her sign-up has only the guests under the address it gave; her other address is its own row, linked to her
    // supporter, without a name on Luma, and with only its own guests: the lobby it's declined for isn't one.
    expect(janesOther).toEqual({
      key: "uusr-jane-2",
      supporter: janes.supporter,
      signup: null,
      name: "j.smith@example.com",
      email: "j.smith@example.com",
      at: new Date("2026-06-01T10:00:00Z"),
      events: {
        "evt-saturday": { from: "luma", status: "approved" },
        "evt-lobby": { from: "luma", status: "declined" },
      },
      bed: null,
      nights: null,
    });
    expect(janes).toMatchObject({
      name: "Jane Smith",
      email: "jane.smith@example.com",
      events: {
        "evt-saturday": { from: "luma", status: "approved" },
        "evt-panel": { from: "luma", status: "approved" },
        "evt-lobby": { from: "luma", status: "approved" },
      },
      bed: "approved",
      nights: ["2027-02-26", "2027-02-27"],
    });
    expect(Object.keys(janes.events)).toHaveLength(3);

    // On her own page: the conference's events still on Luma, soonest first, and where she stands for each, under
    // any of her addresses.
    const column = (id: string, startAt: string) => ({
      id,
      name: `The ${id}`,
      url: `https://luma.com/page-${id}`,
      startAt: new Date(startAt),
    });
    expect(await signupsOf(janes.supporter!)).toEqual([
      {
        conference: {
          id: expect.any(Number),
          slug: "pausecon",
          name: "PauseCon",
          events: [
            column("evt-saturday", "2027-02-27T10:00:00Z"),
            column("evt-panel", "2027-02-28T18:30:00Z"),
            column("evt-lobby", "2027-03-02T11:00:00Z"),
          ],
        },
        at: expect.any(Date),
        events: { ...janes.events, "evt-saturday": { from: "luma", status: "approved" } },
        bed: "approved",
        nights: ["2027-02-26", "2027-02-27"],
      },
    ]);
    // Those events' pages on Luma are how her activity names them, for her page to list each once.
    expect(signupEventLinks(await signupsOf(janes.supporter!))).toEqual([
      "https://luma.com/page-evt-saturday",
      "https://luma.com/page-evt-panel",
      "https://luma.com/page-evt-lobby",
    ]);
    expect(await signupsOf(0)).toEqual([]);
  });

  it("says where a new sign-up stands from what the form asked, before the import has its registrations", async () => {
    await notifications();
    lumaAdds();
    const conference = await pausecon();
    await signUp(conference, FORM, jane());
    // Only staff who see supporters are shown them.
    expect(await signupsToShow(conference.id, false)).toBeNull();
    const [signup] = (await signupsToShow(conference.id, true))!.signups;
    expect(signup.events).toEqual({
      "evt-saturday": { from: "form", status: "registered" },
      "evt-panel": { from: "form", status: "pending" },
    });
  });

  it("counts a conference's sign-ups, and those waiting for a place or a bed", async () => {
    await notifications();
    lumaAdds();
    const conference = await pausecon();
    expect(await signupCounts(conference.id)).toEqual({ signedUp: 0, beds: 0 });
    // Jane asks for the panel and a bed, Ali for the Saturday alone, and Bea for the panel without a bed.
    await signUp(conference, FORM, jane());
    await signUp(
      conference,
      FORM,
      jane({ name: "Ali Khan", email: "ali@example.com", phone: null, events: ["evt-saturday"], bed: false }),
    );
    await signUp(
      conference,
      FORM,
      jane({ name: "Bea Jones", email: "bea@example.com", phone: null, events: ["evt-panel"], bed: false }),
    );
    // Nobody waits for a place till the import brings their registrations from Luma.
    expect(await signupCounts(conference.id)).toEqual({ signedUp: 3, beds: 1 });
    expect(await placesWaiting(conference.id)).toBe(0);

    // The import copies them. Jane's place is approved since; Bea's still waits.
    await addRows(
      "luma_people",
      { user_id: "usr-jane", email: "jane.smith@example.com" },
      { user_id: "usr-bea", email: "bea@example.com" },
      { user_id: "usr-bea-2", email: "b.jones@example.com" },
    );
    await addRows(
      "luma_guests",
      { id: "gst-1", event_id: "evt-panel", user_id: "usr-jane", registered_at: sql("now()") },
      {
        id: "gst-2",
        event_id: "evt-panel",
        user_id: "usr-bea",
        approval_status: "pending_approval",
        registered_at: sql("now()"),
      },
    );
    await linkSupporters();
    expect(await placesWaiting(conference.id)).toBe(1);
    await addRow("luma_guests", {
      id: "gst-3",
      event_id: "evt-panel",
      user_id: "usr-bea-2",
      registered_at: sql("now()"),
    });
    await linkSupporters();
    await query(
      `UPDATE supporter_links SET supporter_id = (SELECT supporter_id FROM supporter_links WHERE luma_user_id = 'usr-bea')
       WHERE luma_user_id = 'usr-bea-2'`,
    );
    // Bea going under another address of hers is its own registration, so the place her sign-up waits for still
    // does, for staff to decide.
    expect(await placesWaiting(conference.id)).toBe(1);
    // A bed decided no longer waits. Bea's other address has signed up too, on Luma.
    await query(
      "UPDATE conference_signups SET bed = 'declined', bed_decided_by = 'jo@pauseai.uk', bed_decided_at = now() WHERE bed = 'waiting'",
    );
    expect(await signupCounts(conference.id)).toEqual({ signedUp: 4, beds: 0 });
  });

  it("gives a conference's sign-ups a page at a time, sorted by name or by when they signed up", async () => {
    await notifications();
    lumaAdds();
    const conference = await pausecon();
    const people = ["Cleo Adams", "Ali Khan", "Bea Jones"];
    for (const [i, name] of people.entries()) {
      await signUp(conference, FORM, jane({ name, email: `person-${i}@example.com`, phone: null, bed: false }));
      await query("UPDATE form_entries SET created_at = created_at - interval '1 day'");
    }
    const names = async (search: Parameters<typeof listSignups>[1], pageSize?: number) =>
      (await listSignups(conference.id, search, pageSize)).signups.map((signup) => signup.name);

    // Newest first unless the URL says, and for a sort the list hasn't.
    expect(await names({})).toEqual(["Bea Jones", "Ali Khan", "Cleo Adams"]);
    expect(await names({ sort: "nonsense", dir: "asc" })).toEqual(["Bea Jones", "Ali Khan", "Cleo Adams"]);
    expect(await names({ sort: "at", dir: "asc" })).toEqual(["Cleo Adams", "Ali Khan", "Bea Jones"]);
    expect(await names({ sort: "name" })).toEqual(["Ali Khan", "Bea Jones", "Cleo Adams"]);
    expect(await names({ sort: "name", dir: "desc" })).toEqual(["Cleo Adams", "Bea Jones", "Ali Khan"]);

    // Two to a page: the second page has the third, and a page past the last has none.
    expect(await listSignups(conference.id, { sort: "name", page: "2" }, 2)).toMatchObject({
      signups: [{ name: "Cleo Adams" }],
      total: 3,
      sort: { key: "name", dir: "asc" },
      page: 2,
      pages: 2,
      pageSize: 2,
    });
    expect(await names({ sort: "name", page: "1" }, 2)).toEqual(["Ali Khan", "Bea Jones"]);
    expect(await names({ page: "9" }, 2)).toEqual([]);
    // A conference with none has one page, of none.
    expect(await listSignups(0)).toMatchObject({ signups: [], total: 0, pages: 1 });
  });
});
