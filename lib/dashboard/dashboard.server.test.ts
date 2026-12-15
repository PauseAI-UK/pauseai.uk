import { afterEach, expect, it, vi } from "vitest";
import {
  addRow,
  addRows,
  addTestLetter,
  addTestMp,
  addTestPolitician,
  describeWithDatabase,
  importFromLuma,
  importFromLumaLater,
  useTestDatabase,
} from "@/tests/database";
import type { FlowLumaEvent, FlowLumaGuest } from "@/lib/server/fixtures/flow-luma";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import { query } from "@/lib/server/db.server";
import { recordFailure, recordRun } from "@/lib/server/import-runs.server";
import { dashboardOf, spanOf } from "./dashboard";
import { eventsTiles } from "./events.server";
import { politiciansTiles } from "./politicians.server";
import { supportersTiles } from "./supporters.server";
import { now } from "@/lib/now";
import type { DashboardWindow } from "@/lib/time-windows";

// Each group of tiles' numbers and what needs a person, put together as the dashboard's page does.

/** The dashboard over the last `days`, as the page puts it together. */
async function dashboard(days: DashboardWindow) {
  const span = spanOf(days, now());
  const [supporters, politicians, events] = await Promise.all([
    supportersTiles(span),
    politiciansTiles(span),
    eventsTiles(span),
  ]);
  return dashboardOf(span, { supporters, politicians, events });
}

/** u1's record as a member, who joined this week, and whose number is on it. */
function civicrmContact() {
  const since = "2026-10-21T00:00:00Z";
  return {
    contact_id: 1,
    email: "u1@example.com",
    first_name: "U1",
    phone: "+447700900001",
    joined_date: "2026-10-15",
    on_hold: false,
    on_hold_since: since,
    no_bulk_email: false,
    no_bulk_email_since: since,
    do_not_email: false,
    do_not_email_since: since,
    do_not_phone: false,
    do_not_phone_since: since,
    do_not_sms: false,
    do_not_sms_since: since,
    newsletter: "not_on_list",
    newsletter_since: since,
    volunteer_updates: "not_on_list",
    volunteer_updates_since: since,
    first_seen_at: since,
  };
}

describeWithDatabase("dashboard", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  /** A real MP and a test MP, with letters, statuses, events, guests, opt-outs, blocks and runs in every window. */
  async function fill() {
    vi.stubEnv("FIXTURE_NOW", "2026-10-21T12:00:00.000Z");
    const real = await addTestPolitician();
    const gone = await addTestPolitician({
      airtableId: "recGone",
      name: "Gordon Gone",
      email: "gone@parliament.uk",
      status: "left_office",
    });
    const test = await addTestMp();
    // Letters to the real MP: one this week, replied to this week; one the week before; one long ago. Letters to the test MP are counted apart.
    for (const [campaign, politicianId, senderEmail, status, sentAt, repliedAt] of [
      ["regulate-letter-pm", real, "old@example.com", "sent", "2026-09-01T10:00:00Z", "2026-09-02T10:00:00Z"],
      ["support-sobel-bill", real, "last@example.com", "sent", "2026-10-10T10:00:00Z", null],
      ["regulate-letter-pm", real, "new@example.com", "sent", "2026-10-20T10:00:00Z", "2026-10-20T15:00:00Z"],
      ["regulate-letter-pm", test, "test@example.com", "sent", "2026-10-19T10:00:00Z", "2026-10-19T12:00:00Z"],
      ["regulate-letter-pm", test, "bounce@example.com", "bounced", "2026-10-18T10:00:00Z", null],
    ] as const) {
      await addTestLetter({ campaign, politicianId, senderEmail, status, sentAt, repliedAt });
    }
    // A mailing's letter this week, which the tile of supporters' letters leaves out.
    const [{ id: mailing }] = await query<{ id: number }>(
      `INSERT INTO mailings (title, airtable_field, audience, channel, provider, state) VALUES ('M', 'dashboard', 'politicians', 'email', 'gmail', 'sent')
       ON CONFLICT (org_id, airtable_field) DO UPDATE SET title = EXCLUDED.title RETURNING id::int`,
    );
    const { id: pauseai } = await addRow("letters", {
      notable_person_id: real,
      sent_at: "2026-10-20T11:00:00Z",
      kind: "pauseai",
    });
    await addRow("letters_from_pauseai", { id: pauseai, mailing_id: mailing });
    // The real MP signed two letters this week, one of them an ask no campaign in code makes; the test MP's
    // status doesn't count, nor does Airtable's, which records signatures from before the site.
    const signed = { ask_kind: "letter", status: "signed", updated_by: "x" };
    await addRows(
      "ask_statuses",
      { ...signed, notable_person_id: real, ask: "frontier-ai-letter", updated_at: "2026-10-15T00:00:00Z" },
      { ...signed, notable_person_id: real, ask: "deepmind-letter", updated_at: "2026-10-17T00:00:00Z" },
      {
        ...signed,
        notable_person_id: real,
        ask: "controlai-letter",
        updated_by: "airtable",
        updated_at: "2026-10-18T00:00:00Z",
      },
      { ...signed, notable_person_id: test, ask: "controlai-letter", updated_at: "2026-10-16T00:00:00Z" },
      {
        notable_person_id: real,
        ask: "edinburgh-conference-2026",
        ask_kind: "event",
        status: "going",
        updated_by: "x",
        updated_at: "2026-10-18T00:00:00Z",
      },
    );
    // u1 is a member who joined this week, before registering on Luma.
    await addRow("civicrm_contacts", civicrmContact());
    // Events: one held this week, one the week before, one to come, one a year ago, and one this week since gone
    // from the calendar. Registrations this week, three weeks ago, and ones that don't count: declined, or since
    // gone from Luma's list. u2 first registered the week before, and declined; u3 a year ago.
    const guest = (event: string, user: string, at: string, status: FlowLumaGuest["approval_status"] = "approved") => ({
      ...lumaGuest(event, { name: user.toUpperCase(), email: `${user}@example.com`, user }, at),
      approval_status: status,
    });
    const toCome = [
      guest("e3", "u1", "2026-10-19T00:00:00Z"),
      guest("e3", "u2", "2026-10-20T00:00:00Z"),
      guest("e3", "u3", "2026-10-19T00:00:00Z", "declined"),
    ];
    const calendar = (removed: FlowLumaEvent[], gone: FlowLumaGuest[]) => [
      lumaEvent("e0", "Last year", "2025-10-20T18:00:00Z", null, {
        guests: [guest("e0", "u3", "2025-10-01T00:00:00Z")],
      }),
      lumaEvent("e1", "This week", "2026-10-18T18:00:00Z", null, {
        guests: [guest("e1", "u3", "2026-10-01T00:00:00Z"), guest("e1", "u2", "2026-10-10T00:00:00Z", "declined")],
      }),
      lumaEvent("e2", "Last week", "2026-10-08T18:00:00Z", null),
      lumaEvent("e3", "To come", "2030-01-01T00:00:00Z", null, { guests: [...toCome, ...gone] }),
      ...removed,
    ];
    const goneGuest = { ...guest("e3", "u3", "2026-10-19T00:00:00Z"), id: "gst-e3-u3-again" };
    await importFromLuma({ events: calendar([lumaEvent("e4", "Removed", "2026-10-18T18:00:00Z", null)], [goneGuest]) });
    // The next run, a day on, finds the one removed and the guest gone.
    await importFromLumaLater({ events: calendar([], []) });
    // So the import has made u1 and the member one supporter, first seen this week; u2 one first seen the week
    // before; and u3 one first seen last year, which isn't new. One more was first seen five weeks ago, by no
    // record there's still to say.
    await addRow("supporters", { created_at: "2026-10-20T00:00:00Z", first_seen_at: "2026-09-15T00:00:00Z" });
    // Unsubscribed: u1, whose block is its answer instead; u2, back again; u3, who counts.
    const fromLuma = { list: "events", source: "luma-webhook", unsubscribed_at: "2026-10-20T00:00:00Z" };
    await addRows(
      "opt_outs",
      { ...fromLuma, address: "u1@example.com", source_ref: "r1" },
      { ...fromLuma, address: "u2@example.com", source_ref: "r2", resubscribed_at: "2026-10-21T00:00:00Z" },
      { ...fromLuma, address: "u3@example.com", source_ref: "r3" },
      { ...fromLuma, address: "deleted.contact@example.com", source_ref: "r4" },
    );
    // u1's number stopped the newsletter by text, which counts though u1's address is blocked.
    await addRow("opt_outs", {
      address: "+447700900001",
      list: "newsletter",
      way: "text",
      source: "civicrm",
      source_ref: "r5",
      unsubscribed_at: "2026-10-20T00:00:00Z",
    });
    // Blocked: the real MP's address, which needs a person; a politician who has left, and a supporter, which don't.
    const problems = await addRows(
      "email_problems",
      {
        at: "2026-10-19T09:30:00Z",
        address: "polly.placeholder.mp@parliament.uk",
        reason: "Mailbox full",
        can_reset: true,
      },
      { at: "2026-10-01T00:00:00Z", address: "gone@parliament.uk", reason: "Mailbox closed", can_reset: true },
      { at: "2026-10-19T00:00:00Z", address: "u1@example.com", kind: "complaint", reason: "" },
    );
    await addRows("email_blocks", ...problems.map((problem) => ({ address: problem.address, problem_id: problem.id })));
    // Runs: the Luma import's newest failed; a politician sync is held; the check is well.
    await recordRun("import-luma", "jo", "ok", { events: 1 });
    await recordFailure("import-luma", "jo", new Error("Luma answered 500"));
    await addRow("import_runs", {
      at: "2026-10-21T00:00:00Z",
      job: "import-parliament",
      started_by: "nightly",
      status: "held",
      result: { changes: { added: [], left: [{ id: 1 }, { id: 2 }], changed: [] }, members: [] },
    });
    await recordRun("import-parliament", "nightly", "ok", { problems: [] });
    return { real, gone, test };
  }

  it("counts each metric in the week and the week before, leaving test MPs out, with the breakdowns, series and actions", async () => {
    const { real } = await fill();
    const result = await dashboard(7);
    expect(result.days).toBe(7);
    expect(result.asOf).toEqual(new Date("2026-10-21T12:00:00.000Z"));
    expect(result.since).toEqual(new Date("2026-10-14T12:00:00.000Z"));
    expect(result.counts).toEqual({
      lettersSent: { current: 1, previous: 1 },
      lettersReplied: { current: 1, previous: 0 },
      // One MP, though they signed two letters and are going to an event; another answer is no yes.
      politiciansAgreed: { current: 1, previous: 0 },
      eventRegistrations: { current: 2, previous: 0 },
      eventsHeld: { current: 1, previous: 1 },
      supportersAdded: { current: 1, previous: 1 },
      // u3 by email and u1 by text; not u1 by email, whose block is its answer, nor u2, back again.
      unsubscribes: { current: 2, previous: 0 },
    });
    // Each answer under the campaign that makes its ask, the code's before pauseai.info's; the event's ask no campaign makes.
    expect(result.byCampaign).toEqual({
      lettersSent: [{ slug: "regulate-letter-pm", title: "Regulate AI developers now", count: 1 }],
      politiciansAgreed: [
        { slug: "pauseai-info-deepmind", title: "Call DeepMind to honour AI Safety Summit pledges", count: 1 },
        { slug: "regulate-letter-pm", title: "Regulate AI developers now", count: 1 },
      ],
    });
    // Only the real MP signed, so the tile leads to them.
    expect(result.agreedMp).toBe(real);
    // Eight weeks, oldest first, the current week last: the registration three weeks ago, then this week's two.
    expect(result.series.eventRegistrations.map((point) => point.count)).toEqual([0, 0, 0, 0, 0, 1, 0, 2]);
    // New supporters once each, under their earliest source: the member who later joined Luma, and last week's on Luma.
    expect(result.supportersBySource.map((point) => point.count)).toEqual([0, 0, 0, 0, 0, 0, 1, 1]);
    expect(result.supportersBySource.slice(-2).map((point) => point.sources)).toEqual([{ luma: 1 }, { civicrm: 1 }]);
    expect(result.supportersBySource[7].from).toEqual(result.since);
    expect(result.series.eventRegistrations[0].from).toEqual(new Date("2026-08-26T12:00:00.000Z"));
    expect(result.series.eventRegistrations[7].from).toEqual(result.since);
  });

  it("bars the letters of a campaign staff made under its own title, beside the code's", async () => {
    vi.stubEnv("FIXTURE_NOW", "2026-10-21T12:00:00.000Z");
    await query(
      "INSERT INTO campaigns (slug, title, created_by, created_at) VALUES ('stop-the-race', 'Stop the race', 'jo@pauseai.uk', now())",
    );
    const politicianId = await addTestPolitician();
    for (const [campaign, senderEmail] of [
      ["stop-the-race", "a@example.com"],
      ["stop-the-race", "b@example.com"],
      ["regulate-letter-pm", "c@example.com"],
    ])
      await addTestLetter({ campaign, politicianId, senderEmail, status: "sent", sentAt: "2026-10-20T10:00:00Z" });
    const result = await dashboard(7);
    expect(result.counts.lettersSent.current).toBe(3);
    expect(result.byCampaign.lettersSent).toEqual([
      { slug: "stop-the-race", title: "Stop the race", count: 2 },
      { slug: "regulate-letter-pm", title: "Regulate AI developers now", count: 1 },
    ]);
  });

  it("counts over a longer window, with the series in windows of that length", async () => {
    const { real } = await fill();
    const result = await dashboard(30);
    expect(result.days).toBe(30);
    expect(result.since).toEqual(new Date("2026-09-21T12:00:00.000Z"));
    expect(result.counts.eventsHeld).toEqual({ current: 2, previous: 0 });
    expect(result.counts.lettersSent).toEqual({ current: 2, previous: 1 });
    expect(result.counts.supportersAdded).toEqual({ current: 2, previous: 1 });
    expect(result.supportersBySource.map((point) => point.count)).toEqual([0, 0, 0, 0, 0, 0, 0, 2]);
    expect(result.supportersBySource[7].sources).toEqual({ luma: 1, civicrm: 1 });
    expect(result.supportersBySource[7].from).toEqual(result.since);
    expect(result.agreedMp).toBe(real);
  });

  it("names no one politician when more than one signed", async () => {
    await fill();
    const peer = await addTestPolitician({
      airtableId: null,
      name: "Lord Example",
      house: "lords",
      constituency: null,
      email: null,
    });
    await addRow("ask_statuses", {
      notable_person_id: peer,
      ask: "controlai-letter",
      ask_kind: "letter",
      status: "signed",
      updated_by: "x",
      updated_at: "2026-10-17T00:00:00Z",
    });
    expect((await dashboard(7)).agreedMp).toBeNull();
  });
});
