import { afterEach, expect, it, vi } from "vitest";
import {
  addRow,
  addRows,
  addTestLetter,
  addTestMp,
  addTestPolitician,
  describeWithDatabase,
  useTestDatabase,
} from "@/tests/database";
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
      `INSERT INTO mailings (title, airtable_field, audience, channel, state) VALUES ('M', 'dashboard', 'politicians', 'email', 'sent')
       ON CONFLICT (airtable_field) DO UPDATE SET title = EXCLUDED.title RETURNING id::int`,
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
    // Supporters first seen this week, the week before, and five weeks ago; and two linked this week, one first
    // seen last year and one by no record with a time, which aren't new.
    const created_at = "2026-10-20T00:00:00Z";
    const [thisWeek, lastWeek, , , noTime] = await addRows(
      "supporters",
      { created_at, first_seen_at: "2026-10-20T00:00:00Z" },
      { created_at, first_seen_at: "2026-10-10T00:00:00Z" },
      { created_at, first_seen_at: "2026-09-15T00:00:00Z" },
      { created_at, first_seen_at: "2025-10-20T00:00:00Z" },
      { created_at, first_seen_at: null },
    );
    // Events: one held this week, one the week before, one to come, one this week gone from the calendar; registrations this week, three weeks ago, and ones that don't count.
    await addRows(
      "luma_events",
      { id: "e1", name: "This week", url: "e1", start_at: "2026-10-18T18:00:00Z" },
      { id: "e2", name: "Last week", url: "e2", start_at: "2026-10-08T18:00:00Z" },
      { id: "e3", name: "To come", url: "e3", start_at: "2030-01-01T00:00:00Z" },
      { id: "e4", name: "Removed", url: "e4", start_at: "2026-10-18T18:00:00Z", removed_at: "2026-10-19T00:00:00Z" },
    );
    await addRows(
      "luma_people",
      { user_id: "u1", email: "u1@example.com", name: "U1" },
      { user_id: "u2", email: "u2@example.com", name: "U2" },
      { user_id: "u3", email: "u3@example.com", name: "U3" },
    );
    await addRows(
      "luma_guests",
      { id: "g1", event_id: "e3", user_id: "u1", registered_at: "2026-10-19T00:00:00Z" },
      { id: "g2", event_id: "e3", user_id: "u2", registered_at: "2026-10-20T00:00:00Z" },
      { id: "g3", event_id: "e3", user_id: "u3", approval_status: "declined", registered_at: "2026-10-19T00:00:00Z" },
      {
        id: "g4",
        event_id: "e3",
        user_id: "u3",
        registered_at: "2026-10-19T00:00:00Z",
        removed_at: "2026-10-20T00:00:00Z",
      },
      { id: "g5", event_id: "e1", user_id: "u3", registered_at: "2026-10-01T00:00:00Z" },
    );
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
    // Sources: this week's supporter was a member before they were a Luma contact; last week's is on Luma; five weeks ago's has no record to say; u3 has an opt-out that counts.
    const since = "2026-10-21T00:00:00Z";
    await addRow("civicrm_contacts", {
      contact_id: 1,
      email: "u1@example.com",
      first_name: "U1",
      phone: "+447700900001",
      joined_date: "2026-10-01",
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
    });
    await addRows(
      "supporter_links",
      { supporter_id: thisWeek.id, luma_user_id: "u1", matched_value: "u1@example.com" },
      { supporter_id: thisWeek.id, civicrm_contact_id: 1, matched_value: "u1@example.com" },
      { supporter_id: lastWeek.id, luma_user_id: "u2", matched_value: "u2@example.com" },
      { supporter_id: noTime.id, luma_user_id: "u3", matched_value: "u3@example.com" },
    );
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
    expect(result.byCampaign).toEqual({
      lettersSent: { "regulate-letter-pm": 1 },
      politiciansAgreed: { "regulate-letter-pm": 1, "deepmind-letter": 1, "edinburgh-conference-2026": 1 },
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
