import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { firstProvider, wentAsOf } from "@/lib/providers";
import { expect, it } from "vitest";
import { sql } from "@/tests/build";
import {
  addEmailSends,
  addRow,
  addRows,
  addTestLetter,
  addTestPolitician,
  describeWithDatabase,
  importFromLuma,
  useTestDatabase,
} from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import { IMPORT_JOBS, type ImportJob } from "@/lib/import-runs";
import { query } from "@/lib/server/db.server";
import { WITH_BROADCASTS } from "@/tests/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";
import { HEALTH_GROUP_NAMES, type HealthCheck, type HealthGroup } from "./health";
import { checkAllHealth, checkHealth } from "./health.server";

const NOW = new Date("2026-11-26T12:00:00Z");
/** `hours` before NOW, for a row's time. */
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);

/** What one check of a group found. */
async function found(group: HealthGroup, check: HealthCheck) {
  return (await checkHealth(group, NOW))!.checks[check];
}

/** The problem each kind of run keeps: a red one, an amber one, and a red one kept before problems had colours. */
const PROBLEMS = {
  ok: [],
  failed: [],
  problem: [{ code: "jobs.couldntRead", values: {}, what: "Couldn't read", tone: "red" }],
  "amber problem": [
    { code: "jobs.civicrmNumbersUnread", values: { count: 3 }, what: "Badly formatted", tone: "amber" },
  ],
  "uncoloured problem": [{ code: "jobs.couldntRead", values: {}, what: "Couldn't read" }],
};

/** A run of `job` at `at`: one that went right, failed, or recorded a problem. */
async function ran(job: ImportJob, at: string, how: keyof typeof PROBLEMS = "ok", triedAgain = false) {
  await addRow("import_runs", {
    job,
    at,
    started_by: "nightly",
    status: how === "failed" ? "failed" : "ok",
    failure: how === "failed" ? { said: "It broke" } : null,
    problems: PROBLEMS[how],
    tried_again: triedAgain,
  });
}

/** Every job run at its last time before NOW, so none is late. */
async function allRanOnTime() {
  for (const job of IMPORT_JOBS) {
    const frequent = job === "import-luma" || job === "read-gmail" || job === "send-mailings";
    await ran(
      job,
      frequent ? "2026-11-26T11:58:00Z" : job === "import-civicrm" ? "2026-11-26T11:49:10Z" : "2026-11-26T06:30:00Z",
    );
  }
}

/** An email the site tried to send, `minutes` before NOW. */
async function tried(outcome: "sent" | "failed" | "refused", minutes: number, imported = false) {
  await addEmailSends({
    at: ago(minutes / 60),
    purpose: "staff-alert",
    address: "jo@pauseai.uk",
    outcome,
    message_id: outcome === "sent" ? `m-${minutes}` : null,
    imported,
  });
}

/** A broadcast to supporters on `channel`, with `copies` sent `hours` before NOW, `delivered` of them marked so: its ID. */
async function broadcast(channel: "text" | "email", copies: number, hours: number, delivered = 0): Promise<number> {
  const { id } = await addRow("mailings", {
    provider: firstProvider(PAUSEAI_UK_ORGANISATION, channel)!,
    title: "",
    channel,
    topic: "newsletter",
    filter: {},
    body: {},
    created_by: "staff@pauseai.uk",
  });
  await query(
    `WITH c AS (
       INSERT INTO broadcast_messages (mailing_id, status, sent_at)
       SELECT $1, CASE WHEN n <= $4 THEN 'delivered' ELSE 'sent' END, $3 FROM generate_series(1, $2::int) n
       RETURNING id, status, sent_at),
     s AS (
       INSERT INTO sends (at, purpose, provider, went_as, address, outcome, message_id, broadcast_message_id)
       SELECT c.sent_at, 'broadcast', $5, ${wentAsOf("$5::text")}, 'x', 'sent', 'm-' || c.id, c.id FROM c
       RETURNING id, broadcast_message_id)
     INSERT INTO send_events (send_id, kind, at)
     SELECT s.id, 'delivered', c.sent_at FROM s JOIN c ON c.id = s.broadcast_message_id WHERE c.status = 'delivered'`,
    [id, copies, ago(hours), delivered, firstProvider(PAUSEAI_UK_ORGANISATION, channel)!],
  );
  return id;
}

/** `n` texts that aren't a broadcast's, such as our answers to replies, sent `hours` before NOW, none delivered. */
async function otherTexts(n: number, hours: number): Promise<void> {
  await query(
    `INSERT INTO sends (at, purpose, provider, went_as, address, outcome, message_id)
     SELECT $2, 'broadcast-answer', 'whatsapp', 'whatsapp', 'x', 'sent', 'answer-' || i FROM generate_series(1, $1::int) i`,
    [n, ago(hours)],
  );
}

/** A mailing to politicians, with `letters` sent `hours` before NOW: its ID and its first letter's. */
async function mailing(letters: number, hours: number): Promise<{ id: number; letter: number }> {
  const polly = await addTestPolitician({ airtableId: null, name: `Polly ${hours}` });
  const { id } = await addRow("mailings", {
    provider: "gmail",
    title: "",
    audience: "politicians",
    filter: {},
    body: {},
    created_by: "staff@pauseai.uk",
  });
  const sent = await query<{ id: number }>(
    `INSERT INTO letters (kind, notable_person_id, status, sent_at)
     SELECT 'pauseai', $1, 'sent', $3 FROM generate_series(1, $2::int) RETURNING id::int AS id`,
    [polly, letters, ago(hours)],
  );
  await query("INSERT INTO letters_from_pauseai (id, mailing_id) SELECT unnest($1::bigint[]), $2", [
    sent.map((letter) => letter.id),
    id,
  ]);
  return { id, letter: sent[0].id };
}

/** A reply to `letter`, `hours` before NOW, from the politician's side unless said. */
async function reply(letter: number, hours: number, from: "politician" | "us" | "supporter" = "politician") {
  await addRow("letter_replies", {
    letter_id: letter,
    account: "policy@pauseai.uk",
    gmail_message_id: `g-${letter}-${hours}`,
    gmail_thread_id: "t",
    from_address: "polly.placeholder.mp@parliament.uk",
    at: ago(hours),
    from_us: from === "us",
    from_supporter: from === "supporter",
    blob_key: `g-${letter}-${hours}`,
    size: 1,
  });
  return `g-${letter}-${hours}`;
}

describeWithDatabase("the health checks", () => {
  useTestDatabase();

  it("answers every group, each with its checks", async () => {
    const groups = await checkAllHealth(NOW);
    expect(groups.map((group) => group.group)).toEqual(HEALTH_GROUP_NAMES);
    expect(Object.keys(groups[4].checks)).toEqual(["letter-replies", "mailing-replies", "broadcast-replies"]);
  });

  it("answers, for an organisation with only some parts, only the groups and checks of what it has", async () => {
    await inOrganisation(WITH_BROADCASTS, async () => {
      const groups = await checkAllHealth(NOW);
      expect(groups.map((group) => group.group)).toEqual([
        "technical/database-and-jobs",
        "technical/sending",
        "product/sign-ups",
        "product/replies",
      ]);
      expect(Object.keys(groups[1].checks)).toEqual(["email-sending", "text-sending"]);
      expect(Object.keys(groups[3].checks)).toEqual(["broadcast-replies"]);
      expect(await checkHealth("product/letters-written", NOW)).toBeUndefined();
    });
  });

  it("finds the database answering", async () => {
    expect(await found("technical/database-and-jobs", "database")).toEqual({ status: "ok" });
  });

  it("finds the jobs good when each ran when it was due, and before any has run", async () => {
    expect(await found("technical/database-and-jobs", "jobs")).toEqual({ status: "ok", late: [], goingWrong: [] });
    await allRanOnTime();
    expect(await checkHealth("technical/database-and-jobs", NOW)).toEqual({
      group: "technical/database-and-jobs",
      status: "ok",
      checks: { database: { status: "ok" }, jobs: { status: "ok", late: [], goingWrong: [] } },
    });
  });

  it("finds a job late by its newest run", async () => {
    await allRanOnTime();
    await query("UPDATE import_runs SET at = '2026-11-26T11:15:13Z' WHERE job = 'read-gmail'");
    // An older run doesn't make it later.
    await ran("read-gmail", "2026-11-26T09:00:00Z");
    expect(await checkHealth("technical/database-and-jobs", NOW)).toMatchObject({
      status: "bad",
      checks: {
        jobs: {
          status: "bad",
          late: [
            {
              job: "read-gmail",
              lastRan: "2026-11-26T11:15:13.000Z",
              nextRunWasDue: "2026-11-26T11:20:00.000Z",
              minutesOverdue: 40,
            },
          ],
          goingWrong: [],
        },
      },
    });
  });

  it("finds a job going wrong after three times in a row, failed or with a red problem", async () => {
    await allRanOnTime();
    await query("DELETE FROM import_runs WHERE job = 'import-civicrm'");
    await ran("import-civicrm", "2026-11-26T11:49:10Z", "failed");
    await ran("import-civicrm", "2026-11-26T10:49:10Z", "uncoloured problem");
    expect(await found("technical/database-and-jobs", "jobs")).toMatchObject({ status: "ok", goingWrong: [] });
    await ran("import-civicrm", "2026-11-26T09:49:10Z", "problem");
    expect(await found("technical/database-and-jobs", "jobs")).toEqual({
      status: "bad",
      late: [],
      goingWrong: [{ job: "import-civicrm", runs: 3 }],
    });
  });

  it("doesn't count a run whose problems are all amber as going wrong", async () => {
    await allRanOnTime();
    await query("DELETE FROM import_runs WHERE job = 'import-civicrm'");
    await ran("import-civicrm", "2026-11-26T11:49:10Z", "amber problem");
    await ran("import-civicrm", "2026-11-26T10:49:10Z", "amber problem");
    await ran("import-civicrm", "2026-11-26T09:49:10Z", "amber problem");
    expect(await found("technical/database-and-jobs", "jobs")).toMatchObject({ status: "ok", goingWrong: [] });
  });

  it("doesn't count one failure tried again at once as three", async () => {
    await allRanOnTime();
    await ran("import-civicrm", "2026-11-26T11:49:11Z", "failed");
    await ran("import-civicrm", "2026-11-26T11:49:12Z", "failed");
    await ran("import-civicrm", "2026-11-26T11:49:14Z", "failed");
    expect(await found("technical/database-and-jobs", "jobs")).toMatchObject({ status: "ok", goingWrong: [] });
  });

  it("counts a run tried again a few minutes later as one time with its tries, which went as the last did", async () => {
    await allRanOnTime();
    await query("DELETE FROM import_runs WHERE job = 'import-civicrm'");
    for (const hour of ["11", "10", "09"]) {
      await ran("import-civicrm", `2026-11-26T${hour}:49:10Z`, "failed", true);
      await ran("import-civicrm", `2026-11-26T${hour}:51:10Z`, "failed", true);
      await ran("import-civicrm", `2026-11-26T${hour}:55:10Z`, "ok");
    }
    expect(await found("technical/database-and-jobs", "jobs")).toMatchObject({ status: "ok", goingWrong: [] });
    await query("DELETE FROM import_runs WHERE job = 'import-civicrm' AND status = 'ok'");
    await ran("import-civicrm", "2026-11-26T11:55:10Z", "failed");
    await ran("import-civicrm", "2026-11-26T10:55:10Z", "failed");
    await ran("import-civicrm", "2026-11-26T09:55:10Z", "failed");
    expect(await found("technical/database-and-jobs", "jobs")).toMatchObject({
      status: "bad",
      goingWrong: [{ job: "import-civicrm", runs: 3 }],
    });
  });

  it("finds email sending good until the three newest tries all failed", async () => {
    expect(await found("technical/sending", "email-sending")).toEqual({ status: "ok", failedInARow: 0 });
    await tried("sent", 30);
    await tried("failed", 20);
    await tried("failed", 10);
    expect(await found("technical/sending", "email-sending")).toEqual({ status: "ok", failedInARow: 2 });
    await tried("failed", 5);
    expect(await found("technical/sending", "email-sending")).toEqual({ status: "bad", failedInARow: 3 });
    // One refused for a blocked address was never tried, and an imported one wasn't ours to send.
    await tried("refused", 2);
    await tried("sent", 1, true);
    expect(await found("technical/sending", "email-sending")).toEqual({ status: "bad", failedInARow: 3 });
    await tried("sent", 0);
    expect(await found("technical/sending", "email-sending")).toEqual({ status: "ok", failedInARow: 0 });
  });

  it("finds text sending bad when fewer than half of enough texts arrived, whatever they were", async () => {
    expect(await found("technical/sending", "text-sending")).toEqual({ status: "ok", handed: 0, delivered: 0 });
    await broadcast("text", 50, 24, 24);
    expect(await checkHealth("technical/sending", NOW)).toMatchObject({
      status: "bad",
      checks: { "text-sending": { status: "bad", handed: 50, delivered: 24 } },
    });
    // Our answers to replies count too.
    await query("DELETE FROM sends");
    await broadcast("text", 25, 24, 24);
    expect(await found("technical/sending", "text-sending")).toEqual({ status: "ok", handed: 25, delivered: 24 });
    await otherTexts(25, 24);
    expect(await found("technical/sending", "text-sending")).toEqual({ status: "bad", handed: 50, delivered: 24 });
  });

  it("counts only texts, handed over long enough ago to have arrived, and not long ago", async () => {
    await broadcast("text", 30, 24, 30);
    // Too new, too old, and an email broadcast.
    await broadcast("text", 100, 1);
    await broadcast("text", 100, 73);
    await broadcast("email", 100, 24);
    expect(await found("technical/sending", "text-sending")).toEqual({ status: "ok", handed: 30, delivered: 30 });
  });

  it("finds the letters queue bad once the oldest letter that can be sent has waited three hours", async () => {
    expect(await found("technical/sending", "letters-queue")).toEqual({
      status: "ok",
      hoursWaited: null,
      limitHours: 3,
    });
    const polly = await addTestPolitician();
    await addTestLetter({ politicianId: polly, status: "queued", createdAt: ago(2).toISOString() });
    expect(await found("technical/sending", "letters-queue")).toEqual({ status: "ok", hoursWaited: 2, limitHours: 3 });
    // One to a blocked address waits for staff, and one sent has gone: neither counts.
    const blocked = await addTestPolitician({ airtableId: "recBlocked", email: "Blocked@parliament.uk" });
    await addTestLetter({ politicianId: blocked, status: "queued", createdAt: ago(10).toISOString() });
    const problem = await addRow("email_problems", {
      address: "blocked@parliament.uk",
      reason: "No such user",
      can_reset: true,
    });
    await addRow("email_blocks", { address: problem.address, problem_id: problem.id });
    await addTestLetter({ politicianId: polly, createdAt: ago(20).toISOString(), senderEmail: "sam@example.com" });
    expect(await found("technical/sending", "letters-queue")).toMatchObject({ status: "ok", hoursWaited: 2 });
    await addTestLetter({
      politicianId: polly,
      status: "queued",
      createdAt: ago(3).toISOString(),
      senderEmail: "kim@example.com",
    });
    expect(await checkHealth("technical/sending", NOW)).toMatchObject({
      status: "bad",
      checks: { "letters-queue": { status: "bad", hoursWaited: 3, limitHours: 3 } },
    });
  });

  it("finds the sign-ups quiet when no one new has come from CiviCRM or Luma for a day", async () => {
    expect(await checkHealth("product/sign-ups", NOW)).toEqual({
      group: "product/sign-ups",
      status: "bad",
      checks: {
        "new-civicrm-people": { status: "bad", hoursSinceLast: null, limitHours: 24 },
        "new-luma-sign-ups": { status: "bad", hoursSinceLast: null, limitHours: 24 },
      },
    });
    const now = sql("now()");
    const contact = (n: number, firstSeen: Date) => ({
      contact_id: n,
      email: `jane${n}@example.com`,
      on_hold: false,
      no_bulk_email: false,
      do_not_email: false,
      do_not_phone: false,
      do_not_sms: false,
      newsletter: "subscribed",
      volunteer_updates: "not_on_list",
      on_hold_since: now,
      no_bulk_email_since: now,
      do_not_email_since: now,
      do_not_phone_since: now,
      do_not_sms_since: now,
      newsletter_since: now,
      volunteer_updates_since: now,
      first_seen_at: firstSeen,
    });
    await addRows("civicrm_contacts", contact(1, ago(30)), contact(2, ago(2)));
    /** Event `id` at NOW, with one guest, who registered `hours` before. */
    const signedUp = (id: string, name: string, hours: number) =>
      importFromLuma({
        events: [
          lumaEvent(id, "A march", NOW.toISOString(), null, {
            guests: [lumaGuest(id, { name, email: `${name.toLowerCase()}@example.com` }, ago(hours).toISOString())],
          }),
        ],
      });
    await signedUp("evt-1", "Jane", 25);
    expect(await checkHealth("product/sign-ups", NOW)).toMatchObject({
      status: "bad",
      checks: {
        "new-civicrm-people": { status: "ok", hoursSinceLast: 2 },
        "new-luma-sign-ups": { status: "bad", hoursSinceLast: 25 },
      },
    });
    // Then Sam registers for another.
    await signedUp("evt-2", "Sam", 1);
    expect((await checkHealth("product/sign-ups", NOW))!.status).toBe("ok");
  });

  it("finds the letters quiet when no supporter has written for four days", async () => {
    const polly = await addTestPolitician();
    await addTestLetter({ politicianId: polly, createdAt: ago(97).toISOString() });
    // A letter of a mailing isn't one a supporter wrote.
    await mailing(1, 1);
    expect(await found("product/letters-written", "letters-written")).toEqual({
      status: "bad",
      hoursSinceLast: 97,
      limitHours: 96,
    });
    await addTestLetter({ politicianId: polly, createdAt: ago(5).toISOString(), senderEmail: "sam2@example.com" });
    expect(await found("product/letters-written", "letters-written")).toMatchObject({
      status: "ok",
      hoursSinceLast: 5,
    });
  });

  it("finds the replies to supporters' letters quiet when no politician has replied for three days", async () => {
    const letter = await addTestLetter({ politicianId: await addTestPolitician() });
    await reply(letter, 80);
    // Ours, the supporter's own, and a reply to a mailing's letter aren't a politician answering a supporter.
    await reply(letter, 3, "us");
    await reply(letter, 2, "supporter");
    await reply((await mailing(1, 100)).letter, 1);
    expect(await found("product/replies", "letter-replies")).toEqual({
      status: "bad",
      hoursSinceLast: 80,
      limitHours: 72,
    });
    await reply(letter, 10);
    expect(await found("product/replies", "letter-replies")).toMatchObject({ status: "ok", hoursSinceLast: 10 });
  });

  it("finds a mailing unanswered when it went to enough, days ago, and no politician has replied", async () => {
    const sent = await mailing(20, 5 * 24);
    expect(await found("product/replies", "mailing-replies")).toEqual({
      status: "bad",
      unanswered: [{ id: sent.id, sent: ago(5 * 24).toISOString() }],
    });
    // Our own message in the thread, and an automatic reply, aren't an answer.
    await reply(sent.letter, 100, "us");
    const auto = await reply(sent.letter, 99);
    await addRow("letter_events", { letter_id: sent.letter, status: "auto_reply", details: { gmailMessageId: auto } });
    expect(await found("product/replies", "mailing-replies")).toMatchObject({ status: "bad" });
    await reply(sent.letter, 50);
    expect(await found("product/replies", "mailing-replies")).toEqual({ status: "ok", unanswered: [] });
  });

  it("doesn't ask of a mailing that's small, new or old", async () => {
    await mailing(19, 5 * 24);
    await mailing(20, 2 * 24);
    await mailing(20, 15 * 24);
    expect(await found("product/replies", "mailing-replies")).toEqual({ status: "ok", unanswered: [] });
  });

  it("finds a broadcast unanswered when it went to enough for its channel, days ago, and nothing came back", async () => {
    const text = await broadcast("text", 200, 3 * 24);
    const email = await broadcast("email", 2000, 3 * 24);
    // Too small for its channel, too new and too old.
    await broadcast("text", 199, 3 * 24);
    await broadcast("email", 1999, 3 * 24);
    await broadcast("text", 200, 24);
    await broadcast("text", 200, 15 * 24);
    expect(await checkHealth("product/replies", NOW)).toMatchObject({
      status: "bad",
      checks: {
        "broadcast-replies": {
          status: "bad",
          unanswered: [
            { id: text, sent: ago(3 * 24).toISOString() },
            { id: email, sent: ago(3 * 24).toISOString() },
          ],
        },
      },
    });
    // Anything that came back counts, an automatic reply too.
    await query(
      `INSERT INTO broadcast_replies (message_id, received_at, from_address, subject, account, gmail_message_id,
         gmail_thread_id, blob_key, automatic)
       SELECT min(id), now(), 'jane@example.com', 'Out of office', 'policy@pauseai.uk', 'g' || mailing_id, 't', 'k', true
       FROM broadcast_messages WHERE mailing_id = ANY($1) GROUP BY mailing_id`,
      [[text, email]],
    );
    expect(await found("product/replies", "broadcast-replies")).toEqual({ status: "ok", unanswered: [] });
  });
});
