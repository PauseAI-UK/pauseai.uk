import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { PROVIDERS, type Provider } from "@/lib/providers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { query } from "@/lib/server/db.server";
import { staffTime } from "@/lib/staff-time";
import {
  addFollower,
  addFollowers,
  addTemplate,
  addVariant,
  EVENT_WORDS,
  followersEvent,
  variantsOf,
} from "@/tests/broadcast-fixtures";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import {
  ALL_BUT_ADMIN,
  addRow,
  addStaff,
  addTestPolitician,
  connectTestGmail,
  describeWithDatabase,
  importFromLuma,
  refuseWrites,
  useTestDatabase,
} from "@/tests/database";
import { sql } from "@/tests/build";
import { server } from "@/tests/fixtures/msw";
import { forgetNumbers } from "./providers.server";
import { recordGmail } from "@/tests/gmail-sends";
import { ADMIN, notifications, toStaff, type Notification } from "@/tests/notifications";
import { resumeBroadcast } from "./drafts.server";
import { createBroadcastDraft } from "./new-draft.server";
import { watch } from "@/lib/notifications/watchers.server";
import { sendDueBroadcasts, startDueBroadcasts, stopTextsOn } from "./sending.server";
import { HAS_MP, MP_NAME, mpLink, registeredFor } from "./broadcasts";
import { keepPicture } from "./text-pictures.server";
import { hashOf } from "@/lib/supporters/preference-links.server";
import { recordOptOut } from "@/lib/supporters/opt-outs.server";
import { recordProblem } from "@/lib/email/email.server";
import { inRun } from "@/lib/server/run-store.server";
import { broadcastProblems, broadcastsCopy } from "./copy";

const POSTMARK = "https://api.postmarkapp.com/email";
const HELLO = "hello@pauseai.uk";
const CHECK = "https://crm.pauseai.info/civicrm/ajax/api4/PauseaiChapterContact/checkSuppression";
const DUE = "2026-11-02T09:00:00Z";
const LATER = Date.parse("2099-01-01T00:00:00Z");
/** Jane and Sam on Luma, as addFollower makes them followers. */
const JANE = { name: "Jane Smith", email: "jane@example.com", user: "usr-jane" };
const SAM = { name: "Sam Jones", email: "sam@example.com", user: "usr-sam" };

/** What the email of a broadcast that gave up starts with: why it stopped, then how many it didn't reach. */
const gaveUpText = (
  title: string,
  reason: Parameters<typeof broadcastsCopy.notifications.broadcastGaveUp.detail>[1],
  notReached: number,
  provider: Provider,
) => {
  const words = broadcastsCopy.notifications.broadcastGaveUp;
  return `${words.detail(title, reason, provider)}\n\n${words.notReached(notReached)}`;
};

type Sent = {
  To: string;
  From: string;
  Subject: string;
  TextBody: string;
  HtmlBody: string;
  Headers: { Name: string; Value: string }[];
  MessageStream: string;
};

/**
 * Postmark taking every email on its broadcast stream, but those `refuse`
 * says no to, as an address it suppressed; each it got. Emails on its other
 * stream, staff's, it takes and leaves out.
 */
function postmark(refuse: (email: Sent) => boolean = () => false) {
  const sent: Sent[] = [];
  server.use(
    http.post(POSTMARK, async ({ request }) => {
      const email = (await request.json()) as Sent;
      if (email.MessageStream !== "broadcast") return HttpResponse.json({ ErrorCode: 0, MessageID: "staff" });
      sent.push(email);
      return refuse(email)
        ? HttpResponse.json({ ErrorCode: 406, Message: "Inactive" }, { status: 422 })
        : HttpResponse.json({ ErrorCode: 0, MessageID: `pm-${sent.length}` });
    }),
  );
  return sent;
}

/** Sam watching broadcast `id`, as scheduling it starts them doing. */
async function scheduledBySam(id: number): Promise<void> {
  await addStaff("sam@pauseai.uk", ALL_BUT_ADMIN);
  await watch({ mailing: id }, "sam@pauseai.uk", "scheduled");
}

/** A broadcast by email under `contact`, due at DUE, made by jo and scheduled by Sam, to go by Gmail unless `provider` says; its ID. */
async function broadcast(contact: string | string[] = "email:events:yes", provider = "gmail"): Promise<number> {
  const id = (await createBroadcastDraft("jo@pauseai.uk", { contact }))!;
  await query(
    `UPDATE mailings SET subject = 'See you there', body = $2, due_at = $3, state = 'scheduled', provider = $4
     WHERE id = $1`,
    [id, JSON.stringify(EVENT_WORDS), DUE, provider],
  );
  await scheduledBySam(id);
  return id;
}

/** A complete CiviCRM pull, just now. */
const pulled = () => addRow("import_runs", { job: "import-civicrm", started_by: "nightly" });

const copies = () =>
  query<{ address: string; status: string; skip: string | null; topics: string[]; sent: boolean }>(
    `SELECT address, status, skip_reason AS skip, topics, sent_at IS NOT NULL AS sent FROM broadcast_messages ORDER BY address`,
  );

const stateOf = async (id: number) =>
  (
    await query<{ state: string; waiting: boolean; reason: string | null; gaveUp: boolean }>(
      `SELECT state, waiting_since IS NOT NULL AS waiting, wait_reason AS reason, gave_up AS "gaveUp" FROM mailings WHERE id = $1`,
      [id],
    )
  )[0];

beforeEach(() => {
  vi.stubEnv("CIVICRM_CHAPTER_KEY", "k");
  vi.stubEnv("CIVICRM_ACCESS_CLIENT_ID", "id");
  vi.stubEnv("CIVICRM_ACCESS_CLIENT_SECRET", "secret");
  vi.stubEnv("POSTMARK_SERVER_TOKEN", "token");
  vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
  vi.setSystemTime(new Date("2026-11-02T10:18:00Z"));
});
// Each test sets Meta's answers its own way, so none sees our number as another's Meta said it.
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  forgetNumbers();
});

/** hello@ having sent `n` emails in the last day. */
const sentToday = (n: number) =>
  query(
    `WITH s AS (
       INSERT INTO sends (purpose, address, outcome, message_id, provider, went_as)
       SELECT 'broadcast', 'x' || i || '@example.com', 'sent', 'earlier-' || i, 'gmail', 'email'
       FROM generate_series(1, $1::int) i RETURNING id)
     INSERT INTO email_sends (send_id, provider, sender) SELECT id, 'gmail', $2 FROM s`,
    [n, HELLO],
  );

/** An hour on from the last failed try at a copy of each broadcast, so each is rested. */
const rested = () => query("UPDATE mailings SET try_failed_at = try_failed_at - interval '1 hour'");

describeWithDatabase("sending broadcasts", () => {
  useTestDatabase();
  beforeEach(() => connectTestGmail(HELLO));

  it("starts one that's due, a copy each, and sends them by hello@'s Gmail with their unsubscribe links and its files", async () => {
    const gmail = recordGmail();
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam Jones" },
    ]);
    await pulled();
    const id = await broadcast();
    await addRow("mailing_attachments", {
      mailing_id: id,
      filename: "map.txt",
      content_type: "text/plain",
      content: Buffer.from("Here"),
    });
    expect(await startDueBroadcasts()).toEqual([id]);
    // At a pace, one after another.
    expect(await sendDueBroadcasts(LATER, 1)).toEqual({ sent: 2, skipped: 0, failed: 0, waiting: 0, left: 0 });
    expect(await copies()).toEqual([
      { address: "jane@example.com", status: "sent", skip: null, topics: ["events"], sent: true },
      { address: "sam@example.com", status: "sent", skip: null, topics: ["events"], sent: true },
    ]);
    const jane = gmail.find((email) => email.headers.get("to")!.includes("jane@"))!;
    const token = /\/api\/unsubscribe\/([\w-]+)>/.exec(jane.headers.get("list-unsubscribe")!)![1];
    const [{ hash, rfc }] = await query<{ hash: string; rfc: string }>(
      `SELECT link_token_hash AS hash, rfc_message_id AS rfc FROM broadcast_messages WHERE address = 'jane@example.com'`,
    );
    // Only the token's hash is kept.
    expect(hash).toBe(hashOf(token));
    expect(jane.account).toBe(HELLO);
    expect(Object.fromEntries(jane.headers)).toMatchObject({
      to: '"Jane Smith" <jane@example.com>',
      from: '"PauseAI UK" <hello@pauseai.uk>',
      subject: "See you there",
      "message-id": `<${rfc}>`,
      "list-unsubscribe": `<https://pauseai.uk/api/unsubscribe/${token}>`,
      "list-unsubscribe-post": "List-Unsubscribe=One-Click",
    });
    expect(jane.raw.match(/^Message-ID:/gim)).toHaveLength(1);
    expect(jane.raw).toContain("map.txt");
    expect(jane.text).toContain("Hi Jane, see you there.");
    expect(jane.text).toContain(
      emailSettingsCopy.footer.text("PauseAI UK", `https://pauseai.uk/contact-preferences/m/${token}`),
    );
    expect(jane.html).toContain(`href="https://pauseai.uk/contact-preferences/m/${token}"`);
    expect(await stateOf(id)).toEqual({ state: "sent", waiting: false, reason: null, gaveUp: false });
    expect(await query("SELECT outcome FROM sends ORDER BY id")).toEqual([{ outcome: "sent" }, { outcome: "sent" }]);
    expect(
      await query(`SELECT s.purpose, s.provider, x.sender, s.broadcast_message_id IS NOT NULL AS copy
                   FROM sends s JOIN email_sends x ON x.send_id = s.id ORDER BY s.id`),
    ).toEqual([
      { purpose: "broadcast", provider: "gmail", sender: HELLO, copy: true },
      { purpose: "broadcast", provider: "gmail", sender: HELLO, copy: true },
    ]);
    expect(await query("SELECT action FROM audit_log WHERE actor = 'send-mailings' ORDER BY id")).toEqual([
      { action: "start mailing" },
      { action: "finish mailing" },
    ]);
  });

  /** An event message by email to those going to `events`, due at DUE, scheduled by jo, to go by Gmail; its ID. */
  async function eventMessage(events: string | string[] = "evt-1"): Promise<number> {
    const id = (await createBroadcastDraft("jo@pauseai.uk", { event: events }, "email"))!;
    await query(
      `UPDATE mailings SET subject = 'The venue', body = $2, due_at = $3, state = 'scheduled', provider = 'gmail' WHERE id = $1`,
      [id, JSON.stringify(EVENT_WORDS), DUE],
    );
    return id;
  }

  it("sends an event message to everyone going, opted out or not, with no word from CiviCRM, its foot naming their events", async () => {
    const gmail = recordGmail();
    let asked = false;
    server.use(
      http.post(CHECK, () => {
        asked = true;
        return HttpResponse.json({ values: [] });
      }),
    );
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam Jones" },
    ]);
    await recordOptOut({
      address: "sam@example.com",
      list: "all",
      source: "link",
      sourceRef: "x",
      unsubscribedAt: new Date(),
    });
    // Jane is going to a second event of the message's, Sam isn't.
    await importFromLuma({
      events: [
        { ...followersEvent(), name: "Lobby & tea", url: "https://luma.com/lobby" },
        lumaEvent("evt-2", "Sunday talks", "2026-10-02T18:00:00Z", null, {
          url: "https://luma.com/talks",
          guests: [lumaGuest("evt-2", JANE, "2026-09-21T10:00:00Z")],
        }),
      ],
    });
    const id = await eventMessage(["evt-1", "evt-2"]);
    // No CiviCRM pull has finished, which one under a list would wait for.
    expect(await startDueBroadcasts()).toEqual([id]);
    expect(await sendDueBroadcasts(LATER, 1)).toEqual({ sent: 2, skipped: 0, failed: 0, waiting: 0, left: 0 });
    expect(asked).toBe(false);
    expect(await copies()).toEqual([
      { address: "jane@example.com", status: "sent", skip: null, topics: [], sent: true },
      { address: "sam@example.com", status: "sent", skip: null, topics: [], sent: true },
    ]);
    const jane = gmail.find((email) => email.headers.get("to")!.includes("jane@"))!;
    const sam = gmail.find((email) => email.headers.get("to")!.includes("sam@"))!;
    const token = /\/api\/unsubscribe\/([\w-]+)>/.exec(jane.headers.get("list-unsubscribe")!)![1];
    expect(jane.text).toContain(
      emailSettingsCopy.goingFooter.text(
        "Lobby & tea (https://luma.com/lobby) and Sunday talks (https://luma.com/talks)",
        true,
      ),
    );
    expect(jane.html).toContain(
      '<a href="https://luma.com/lobby">Lobby &amp; tea</a> and <a href="https://luma.com/talks">Sunday talks</a>',
    );
    // Its foot has no unsubscribe link of ours: its headers' one click is what a mail app's Unsubscribe uses.
    expect(jane.html).not.toContain("contact-preferences");
    expect(jane.text).not.toContain("contact-preferences");
    expect(token).toMatch(/^[\w-]+$/);
    // Sam is going to one of them, so his foot names it alone.
    expect(sam.text).toContain(emailSettingsCopy.goingFooter.text("Lobby & tea (https://luma.com/lobby)", false));
    expect(sam.text).not.toContain("Sunday talks");
    expect((await stateOf(id)).state).toBe("sent");
  });

  it("skips an event message's copy to someone who has cancelled since, or whose address is blocked since", async () => {
    recordGmail();
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam Jones" },
      { id: "usr-ann", email: "ann@example.com", name: "Ann Lee" },
    ]);
    await eventMessage();
    await startDueBroadcasts();
    await query("UPDATE luma_guests SET approval_status = 'declined' WHERE user_id = 'usr-sam'");
    await recordProblem({ address: "ann@example.com", messageId: null, kind: "hard", reason: "Gone", canReset: true });
    expect(await sendDueBroadcasts(LATER, 1)).toMatchObject({ sent: 1, skipped: 2 });
    expect(await copies()).toMatchObject([
      { address: "ann@example.com", status: "skipped", skip: "blocked" },
      { address: "jane@example.com", status: "sent", skip: null },
      { address: "sam@example.com", status: "skipped", skip: "not-going" },
    ]);
    // With every copy skipped, none is left to send.
    await query("UPDATE luma_guests SET removed_at = now() WHERE user_id = 'usr-jane'");
    await eventMessage();
    await startDueBroadcasts();
    expect(await sendDueBroadcasts(LATER, 1)).toMatchObject({ sent: 0 });
  });

  describe("one that keeps adding people", () => {
    /** When `user` signed up for every event they're going to. */
    const signedUp = (user: string, at: string) =>
      query("UPDATE luma_guests SET registered_at = $2 WHERE user_id = $1", [user, at]);

    /** Broadcast `id` keeping on adding people, `days` after `what`, till `endsAt`, from the clock's now. */
    const keepsAdding = (id: number, days: number, what: "event-signup" | "first-seen", endsAt: string) =>
      query(
        "UPDATE mailings SET after_days = $2, after_what = $3, ends_at = $4, due_at = $5, finish_minutes = NULL WHERE id = $1",
        [id, days, what, endsAt, new Date()],
      );

    it("goes at once to those past their days, then to each as they pass theirs, once each, and is sent at its end", async () => {
      const sent = await notifications();
      recordGmail();
      await addFollowers([
        { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
        { id: "usr-sam", email: "sam@example.com", name: "Sam Jones" },
        { id: "usr-ann", email: "ann@example.com", name: "Ann Lee" },
      ]);
      // Jane signed up weeks ago, Sam an hour ago; Ann a day ago, but she has cancelled, so the filter doesn't find her.
      await signedUp("usr-sam", "2026-11-02T09:18:00Z");
      await signedUp("usr-ann", "2026-11-01T09:00:00Z");
      await query("UPDATE luma_guests SET approval_status = 'declined' WHERE user_id = 'usr-ann'");
      const id = await eventMessage();
      await scheduledBySam(id);
      await keepsAdding(id, 1, "event-signup", "2026-11-05T00:00:00Z");
      expect(await startDueBroadcasts()).toEqual([id]);
      expect(await sendDueBroadcasts(LATER, 1)).toMatchObject({ sent: 1, left: 0 });
      expect((await copies()).map((copy) => copy.address)).toEqual(["jane@example.com"]);
      // With nothing left to go, it's still adding people till its end.
      expect((await stateOf(id)).state).toBe("sending");
      // A day after Sam signed up, he gets it, and Jane doesn't again.
      vi.setSystemTime(new Date("2026-11-03T09:18:00Z"));
      expect(await sendDueBroadcasts(LATER, 1)).toMatchObject({ sent: 1 });
      expect(await sendDueBroadcasts(LATER, 1)).toMatchObject({ sent: 0 });
      // Ann is going again before its end, so she gets it then.
      await query("UPDATE luma_guests SET approval_status = 'approved' WHERE user_id = 'usr-ann'");
      expect(await sendDueBroadcasts(LATER, 1)).toMatchObject({ sent: 1 });
      expect((await copies()).map((copy) => copy.status)).toEqual(["sent", "sent", "sent"]);
      // Past its end, it's sent, not stopped, and nobody is told it stopped.
      const told = sent.length;
      vi.setSystemTime(new Date("2026-11-05T00:03:00Z"));
      expect(await sendDueBroadcasts(LATER, 1)).toMatchObject({ sent: 0 });
      expect(await stateOf(id)).toEqual({ state: "sent", waiting: false, reason: null, gaveUp: false });
      expect(sent).toHaveLength(told);
    });

    it("counts from someone's earliest sign-up for its events that they're still going by", async () => {
      recordGmail();
      await addFollower("usr-jane", "jane@example.com", "Jane Smith");
      await signedUp("usr-jane", "2026-11-02T09:00:00Z");
      await importFromLuma({
        events: [
          followersEvent(),
          lumaEvent("evt-2", "Sunday talks", "2026-12-02T18:00:00Z", null, {
            guests: [lumaGuest("evt-2", JANE, "2026-10-21T10:00:00Z")],
          }),
        ],
      });
      const id = await eventMessage(["evt-1", "evt-2"]);
      await keepsAdding(id, 3, "event-signup", "2026-11-30T00:00:00Z");
      await startDueBroadcasts();
      expect(await sendDueBroadcasts(LATER, 1)).toMatchObject({ sent: 1 });
    });

    it("adds people to one under a list only with a CiviCRM pull in the last day, counting from when we first saw them", async () => {
      recordGmail();
      await addFollowers([
        { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
        { id: "usr-sam", email: "sam@example.com", name: "Sam Jones" },
      ]);
      await query("UPDATE supporters SET first_seen_at = '2026-09-01T00:00:00Z'");
      await query(
        `UPDATE supporters SET first_seen_at = '2026-11-02T10:00:00Z'
         WHERE id = (SELECT supporter_id FROM supporter_links WHERE luma_user_id = 'usr-sam')`,
      );
      await pulled();
      const id = await broadcast();
      await keepsAdding(id, 2, "first-seen", "2026-11-30T00:00:00Z");
      await startDueBroadcasts();
      expect(await sendDueBroadcasts(LATER, 1)).toMatchObject({ sent: 1 });
      // Two days on, with no pull since, Sam waits for one.
      vi.setSystemTime(new Date("2026-11-04T10:03:00Z"));
      await query("DELETE FROM import_runs");
      expect(await sendDueBroadcasts(LATER, 1)).toMatchObject({ sent: 0 });
      expect(await copies()).toHaveLength(1);
      await pulled();
      expect(await sendDueBroadcasts(LATER, 1)).toMatchObject({ sent: 1 });
    });

    it("stops at its end with copies still to go, telling its watchers who it didn't reach", async () => {
      const sent = await notifications();
      recordGmail();
      await addFollower("usr-jane", "jane@example.com", "Jane Smith");
      const id = await eventMessage();
      await scheduledBySam(id);
      await keepsAdding(id, 0, "event-signup", "2026-11-03T00:00:00Z");
      await startDueBroadcasts();
      await sentToday(1800);
      await sendDueBroadcasts(LATER, 0);
      vi.setSystemTime(new Date("2026-11-03T00:03:00Z"));
      await sendDueBroadcasts(LATER, 0);
      expect(await stateOf(id)).toEqual({ state: "cancelled", waiting: true, reason: "limit", gaveUp: true });
      expect(sent.at(-1)!.TextBody).toContain(gaveUpText("The venue", "limit", 1, "gmail"));
    });

    it("counts those past their days as those it didn't reach, when it never started by its end", async () => {
      const sent = await notifications();
      await addFollowers([
        { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
        { id: "usr-sam", email: "sam@example.com", name: "Sam Jones" },
      ]);
      await signedUp("usr-sam", "2026-11-02T09:18:00Z");
      const id = await eventMessage();
      await scheduledBySam(id);
      await keepsAdding(id, 1, "event-signup", "2026-11-02T10:00:00Z");
      expect(await startDueBroadcasts()).toEqual([]);
      expect((await stateOf(id)).gaveUp).toBe(true);
      expect(sent.at(-1)!.TextBody).toContain(gaveUpText("The venue", "limit", 1, "gmail"));
    });
  });

  it("puts their MP's name and a link to write to them, by the copy's own token, in an email's part for those with an MP", async () => {
    await addRow("postcode_places", {
      postcode: "M11AE",
      latitude: 53.4794,
      longitude: -2.2353,
      place: "Manchester",
      region: "england",
      constituency: "Manchester Central",
      constituency_checked: true,
    });
    await addTestPolitician({ name: "Lucy Powell", constituency: "Manchester Central" });
    const gmail = recordGmail();
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith", postcode: "M1 1AE" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam Jones" },
    ]);
    await pulled();
    const id = await broadcast();
    const field = (name: string) => ({ type: "field", attrs: { field: name } });
    const ask = {
      type: "onlyFor",
      attrs: { condition: HAS_MP },
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Write to " },
            field(MP_NAME),
            { type: "text", text: ": " },
            field(mpLink("support-sobel-bill")),
          ],
        },
      ],
    };
    await query("UPDATE mailings SET body = $2 WHERE id = $1", [
      id,
      JSON.stringify({ ...EVENT_WORDS, content: [...EVENT_WORDS.content, ask] }),
    ]);
    await startDueBroadcasts();
    expect(await sendDueBroadcasts(LATER, 1)).toMatchObject({ sent: 2, failed: 0 });
    const to = (who: string) => gmail.find((email) => email.headers.get("to")!.includes(who))!;
    const token = /\/api\/unsubscribe\/([\w-]+)>/.exec(to("jane@").headers.get("list-unsubscribe")!)![1];
    expect(to("jane@").text).toContain(`Write to Lucy Powell: https://pauseai.uk/write/${token}/support-sobel-bill`);
    expect(to("sam@").text).not.toContain("Write to");
  });

  it("sends a part about where their MP stands only to those with an MP, keeping on each copy only what its words use", async () => {
    await addRow("postcode_places", {
      postcode: "M11AE",
      latitude: 53.4794,
      longitude: -2.2353,
      place: "Manchester",
      region: "england",
      constituency: "Manchester Central",
      constituency_checked: true,
    });
    await addTestPolitician({ name: "Lucy Powell", constituency: "Manchester Central" });
    const gmail = recordGmail();
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith", postcode: "M1 1AE" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam Jones" },
    ]);
    await pulled();
    const id = await broadcast();
    // Lucy was never asked to sign ControlAI's letter, and hasn't signed ours.
    const part = (condition: string, text: string) => ({
      type: "onlyFor",
      attrs: { condition },
      content: [{ type: "paragraph", content: [{ type: "text", text }] }],
    });
    const parts = [
      part("controlai-letter:never", "Ask your MP to sign."),
      part("!frontier-ai-letter:signed", "Tell your MP about ours."),
    ];
    await query("UPDATE mailings SET body = $2 WHERE id = $1", [
      id,
      JSON.stringify({ ...EVENT_WORDS, content: [...EVENT_WORDS.content, ...parts] }),
    ]);
    await startDueBroadcasts();
    const meets = await query<{ meets: string[] }>(
      "SELECT merge_values -> 'meets' AS meets FROM broadcast_messages ORDER BY address",
    );
    expect(meets.map((one) => one.meets.filter((met) => met.includes("-letter:")))).toEqual([
      ["controlai-letter:never"],
      [],
    ]);
    expect(meets[0].meets).toContain(HAS_MP);
    expect(await sendDueBroadcasts(LATER, 1)).toMatchObject({ sent: 2, failed: 0 });
    const to = (who: string) => gmail.find((email) => email.headers.get("to")!.includes(who))!;
    expect(to("jane@").text).toContain("Ask your MP to sign.");
    expect(to("jane@").text).toContain("Tell your MP about ours.");
    expect(to("sam@").text).not.toContain("your MP");
  });

  it("sends by Postmark 180ms apart, so 20,000 an hour at most, as Postmark asks", async () => {
    const at: number[] = [];
    server.use(
      http.post(POSTMARK, () => {
        at.push(performance.now());
        return HttpResponse.json({ ErrorCode: 0, MessageID: `pm-${at.length}` });
      }),
    );
    for (const name of ["ann", "bo", "cy"]) await addFollower(`usr-${name}`, `${name}@example.com`, name);
    await pulled();
    await broadcast("email:events:yes", "postmark");
    await startDueBroadcasts();
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 3, left: 0 });
    expect(at).toHaveLength(3);
    for (const i of [1, 2]) expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(175);
  });

  it("sends by Postmark's broadcast stream one that says so", async () => {
    const sent = postmark();
    await addFollower("usr-jane", "jane@example.com", "Jane Smith");
    await pulled();
    const id = await broadcast("email:events:yes", "postmark");
    await startDueBroadcasts();
    expect(await sendDueBroadcasts(LATER)).toEqual({ sent: 1, skipped: 0, failed: 0, waiting: 0, left: 0 });
    const [{ rfc }] = await query<{ rfc: string }>("SELECT rfc_message_id AS rfc FROM broadcast_messages");
    expect(sent).toEqual([
      expect.objectContaining({
        To: '"Jane Smith" <jane@example.com>',
        From: '"PauseAI UK" <hello@pauseai.uk>',
        MessageStream: "broadcast",
        Headers: [
          expect.objectContaining({ Name: "List-Unsubscribe" }),
          { Name: "List-Unsubscribe-Post", Value: "List-Unsubscribe=One-Click" },
          { Name: "Message-ID", Value: `<${rfc}>` },
        ],
      }),
    ]);
    expect(await query("SELECT provider, broadcast_message_id IS NOT NULL AS copy FROM sends")).toEqual([
      { provider: "postmark", copy: true },
    ]);
    expect((await stateOf(id)).state).toBe("sent");
  });

  it("sends March to Freeze AI's from its name and hello@, its postal address at the foot, waiting for no CiviCRM pull", async () => {
    const sent = postmark();
    const atAlliance = <T>(work: () => Promise<T>) => inOrganisation(ALLIANCE_ORGANISATION, work);
    await atAlliance(() => addFollower("usr-dana", "dana@example.com", "Dana Treaty"));
    const id = await atAlliance(() => broadcast("email:events:yes", "postmark"));
    await atAlliance(startDueBroadcasts);
    const run = await atAlliance(() => sendDueBroadcasts(LATER));
    expect(run).toMatchObject({ sent: 1, waiting: 0 });
    expect(sent).toEqual([expect.objectContaining({ From: `"March to Freeze AI" <hello@${ALLIANCE_HOST}>` })]);
    const address = emailSettingsCopy.postalAddress("March to Freeze AI", ALLIANCE_ORGANISATION.email.postalAddress!);
    expect(sent[0].TextBody).toContain(address);
    expect(sent[0].HtmlBody).toContain(address);
    expect((await atAlliance(() => stateOf(id))).state).toBe("sent");
  });

  it("starts none not due, and one due overnight in the night", async () => {
    await pulled();
    const id = await broadcast();
    vi.setSystemTime(new Date("2026-11-02T08:18:00Z"));
    expect(await startDueBroadcasts()).toEqual([]);
    await query("UPDATE mailings SET due_at = '2026-11-02T03:03:00Z' WHERE id = $1", [id]);
    vi.setSystemTime(new Date("2026-11-02T03:03:00Z"));
    expect(await startDueBroadcasts()).toEqual([id]);
  });

  it("waits while no CiviCRM pull has finished for a day, telling staff once, and goes once one has", async () => {
    const sent = await notifications();
    const gmail = recordGmail();
    await addFollower("usr-jane", "jane@example.com", "Jane Smith");
    const id = await broadcast();
    expect(await startDueBroadcasts()).toEqual([]);
    expect(await startDueBroadcasts()).toEqual([]);
    expect(await stateOf(id)).toEqual({ state: "scheduled", waiting: true, reason: "pull", gaveUp: false });
    expect(sent).toEqual([
      expect.objectContaining({
        To: toStaff(ADMIN, "sam@pauseai.uk"),
        Subject: broadcastsCopy.notifications.broadcastWaiting.title("See you there"),
      }),
    ]);
    await pulled();
    expect(await startDueBroadcasts()).toEqual([id]);
    expect(await stateOf(id)).toEqual({ state: "sending", waiting: false, reason: null, gaveUp: false });
    await sendDueBroadcasts(LATER, 0);
    expect(gmail).toHaveLength(1);
  });

  it("stops one still waiting three days after its time, and tells its watchers", async () => {
    const sent = await notifications();
    await addFollower("usr-jane", "jane@example.com", "Jane Smith");
    const id = await broadcast();
    await startDueBroadcasts();
    vi.setSystemTime(new Date("2026-11-05T10:17:00Z"));
    await startDueBroadcasts();
    expect(await stateOf(id)).toEqual({ state: "scheduled", waiting: true, reason: "pull", gaveUp: false });
    vi.setSystemTime(new Date("2026-11-05T10:18:00Z"));
    await startDueBroadcasts();
    expect(await stateOf(id)).toEqual({ state: "cancelled", waiting: true, reason: "pull", gaveUp: true });
    expect(sent.map((email) => email.Subject)).toEqual([
      broadcastsCopy.notifications.broadcastWaiting.title("See you there"),
      broadcastsCopy.notifications.broadcastGaveUp.title["pull"]("See you there"),
    ]);
    // It says when it stops: three days from when it began to wait.
    expect(sent[0].TextBody).toContain(staffTime(new Date("2026-11-05T10:18:00Z"), PAUSEAI_UK_ORGANISATION));
    // It never started, so who it didn't reach is everyone it would go to.
    expect(sent[1].TextBody).toContain(gaveUpText("See you there", "pull", 1, "gmail"));
    expect(await query("SELECT details FROM audit_log WHERE action = 'stop broadcast'")).toEqual([
      { details: { id, was: "scheduled" } },
    ]);
  });

  it("checks each copy just before it goes: an opt-out since, a block, or CiviCRM's say skips it", async () => {
    recordGmail();
    for (const [n, email] of ["out", "blocked", "bulk", "bulklifted", "all", "fine"].entries()) {
      await addFollower(`usr-${n}`, `${email}@example.com`, email);
    }
    // bulklifted@ lifted "No bulk emails" on the settings page, and it hasn't reached CiviCRM yet.
    const choice = await addRow("preference_choices", {
      address: "bulklifted@example.com",
      topic: "bulk",
      wording: "Yes",
    });
    await addRow("civicrm_updates", {
      choice_id: choice.id,
      change: "allow_bulk_email",
      email: "bulklifted@example.com",
      occurred_at: sql("now()"),
      source: "pauseai.uk",
      wording: "Yes",
    });
    server.use(
      http.post(CHECK, async ({ request }) => {
        const { email } = JSON.parse(new URLSearchParams(await request.text()).get("params")!) as { email: string[] };
        return HttpResponse.json({
          values: email.map((address) => ({
            email: address,
            block: address.startsWith("bulk") ? "bulk" : address.startsWith("all") ? "all" : "none",
          })),
        });
      }),
    );
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    await recordOptOut({
      address: "out@example.com",
      list: "events",
      source: "link",
      sourceRef: "1",
      unsubscribedAt: new Date(),
    });
    await recordProblem({
      address: "blocked@example.com",
      messageId: null,
      kind: "hard",
      reason: "Gone",
      canReset: true,
    });
    expect(await sendDueBroadcasts(LATER, 0)).toEqual({ sent: 1, skipped: 5, failed: 0, waiting: 0, left: 0 });
    expect((await copies()).map((copy) => [copy.address, copy.status, copy.skip])).toEqual([
      ["all@example.com", "skipped", "suppressed"],
      ["blocked@example.com", "skipped", "blocked"],
      ["bulk@example.com", "skipped", "suppressed"],
      ["bulklifted@example.com", "skipped", "suppressed"],
      ["fine@example.com", "sent", null],
      ["out@example.com", "skipped", "unsubscribed"],
    ]);
    expect(
      await query("SELECT address, list, source FROM opt_outs WHERE source = 'civicrm-check' ORDER BY address"),
    ).toEqual([
      { address: "all@example.com", list: "all", source: "civicrm-check" },
      { address: "bulk@example.com", list: "bulk", source: "civicrm-check" },
    ]);
    expect((await stateOf(id)).state).toBe("sent");
  });

  it("sends nothing to those PauseAI Global says not to email at all", async () => {
    const gmail = recordGmail();
    await addFollower("usr-all", "all@example.com", "All");
    server.use(http.post(CHECK, () => HttpResponse.json({ values: [{ email: "all@example.com", block: "all" }] })));
    await pulled();
    await broadcast();
    await startDueBroadcasts();
    expect(await sendDueBroadcasts(LATER, 0)).toMatchObject({ sent: 0, skipped: 1 });
    expect(gmail).toEqual([]);
  });

  it("skips a copy whose consent ended, as no permission", async () => {
    recordGmail();
    await addFollower("usr-jane", "jane@example.com", "Jane Smith");
    await pulled();
    await broadcast();
    await startDueBroadcasts();
    await query("UPDATE luma_people SET contact_since = NULL");
    await sendDueBroadcasts(LATER, 0);
    expect((await copies()).map((copy) => copy.skip)).toEqual(["no-permission"]);
  });

  it("sends nothing unchecked: CiviCRM not answering has it wait, and say so", async () => {
    const sent = await notifications();
    const gmail = recordGmail();
    await addFollower("usr-jane", "jane@example.com", "Jane Smith");
    server.use(http.post(CHECK, () => new HttpResponse("Down", { status: 503 })));
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    const { run, problems } = await inRun(async (r) => ({
      run: await sendDueBroadcasts(LATER, 0),
      problems: r.problems,
    }));
    expect(run).toEqual({ sent: 0, skipped: 0, failed: 0, waiting: 1, left: 1 });
    expect(problems.map((p) => p.what)).toEqual([broadcastProblems.civicrmCheckFailed().what]);
    expect(gmail).toEqual([]);
    expect(await stateOf(id)).toEqual({ state: "sending", waiting: true, reason: "civicrm", gaveUp: false });
    // What CiviCRM said is kept for its page, and staff are told it.
    const failure = async () => (await query("SELECT wait_failure FROM mailings WHERE id = $1", [id]))[0].wait_failure;
    expect(await failure()).toEqual({
      said: "CiviCRM request failed with status 503: Down",
      service: "civicrm",
      kind: "server-error",
      status: 503,
    });
    expect(sent.map((email) => email.Subject)).toEqual([
      broadcastsCopy.notifications.broadcastWaiting.title("See you there"),
    ]);
    expect(sent[0].TextBody).toContain("CiviCRM said: CiviCRM request failed with status 503: Down");
    // CiviCRM answers again: it goes, and waits no more.
    server.resetHandlers();
    recordGmail();
    await sendDueBroadcasts(LATER, 0);
    expect(await stateOf(id)).toEqual({ state: "sent", waiting: false, reason: null, gaveUp: false });
    expect(await failure()).toBeNull();
  });

  it("stops one that started but CiviCRM hasn't answered for three days, telling who it didn't reach", async () => {
    const sent = await notifications();
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam" },
    ]);
    server.use(http.post(CHECK, () => new HttpResponse("Down", { status: 503 })));
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    await inRun(() => sendDueBroadcasts(LATER, 0));
    vi.setSystemTime(new Date("2026-11-05T10:18:00Z"));
    await inRun(() => sendDueBroadcasts(LATER, 0));
    expect(await stateOf(id)).toEqual({ state: "cancelled", waiting: true, reason: "civicrm", gaveUp: true });
    expect((await copies()).map((copy) => copy.status)).toEqual(["cancelled", "cancelled"]);
    expect(sent.at(-1)!.TextBody).toContain(gaveUpText("See you there", "civicrm", 2, "gmail"));
  });

  it("goes on waiting, not stopping, when CiviCRM first fails days into sending: its three days run from then", async () => {
    const sent = await notifications();
    recordGmail();
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam" },
    ]);
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    // One goes, and hello@ is at its limit for the day.
    await sentToday(1799);
    await sendDueBroadcasts(LATER, 0);
    // Three days on, still sending, CiviCRM doesn't answer: its three days of waiting end before its seven do.
    vi.setSystemTime(new Date("2026-11-05T10:18:00Z"));
    await query("UPDATE sends SET at = at - interval '1 day'");
    server.use(http.post(CHECK, () => new HttpResponse("Down", { status: 503 })));
    await inRun(() => sendDueBroadcasts(LATER, 0));
    expect(await stateOf(id)).toEqual({ state: "sending", waiting: true, reason: "civicrm", gaveUp: false });
    expect((await copies()).map((copy) => copy.status).sort()).toEqual(["scheduled", "sent"]);
    expect(sent.map((email) => email.Subject)).toEqual([
      broadcastsCopy.notifications.broadcastWaiting.title("See you there"),
    ]);
    expect(sent[0].TextBody).toContain(staffTime(new Date("2026-11-08T10:18:00Z"), PAUSEAI_UK_ORGANISATION));
    // Three days of that stops it.
    vi.setSystemTime(new Date("2026-11-08T10:18:00Z"));
    await inRun(() => sendDueBroadcasts(LATER, 0));
    expect(await stateOf(id)).toEqual({ state: "cancelled", waiting: true, reason: "civicrm", gaveUp: true });
  });

  it("blocks an address Postmark says it suppressed, and fails a copy Postmark or Gmail won't take", async () => {
    postmark((email) => email.To.includes("gone@"));
    await addFollowers([
      { id: "usr-gone", email: "gone@example.com", name: "Gone" },
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
    ]);
    await pulled();
    await broadcast("email:events:yes", "postmark");
    await startDueBroadcasts();
    expect(await sendDueBroadcasts(LATER)).toEqual({ sent: 1, skipped: 1, failed: 0, waiting: 0, left: 0 });
    expect(await query("SELECT address FROM email_blocks")).toEqual([{ address: "gone@example.com" }]);

    // Postmark refusing the email itself fails it.
    server.use(http.post(POSTMARK, () => HttpResponse.json({ ErrorCode: 300, Message: "Invalid" }, { status: 422 })));
    await broadcast("email:events:yes", "postmark");
    await startDueBroadcasts();
    // Jane alone, as the address that bounced isn't sent to.
    expect((await inRun(() => sendDueBroadcasts(LATER))).failed).toBe(1);

    // Postmark down: it waits, failed by nobody, as the next would fail the same.
    server.use(http.post(POSTMARK, () => new HttpResponse("Down", { status: 500 })));
    const down = await broadcast("email:events:yes", "postmark");
    await startDueBroadcasts();
    expect(await inRun(() => sendDueBroadcasts(LATER))).toMatchObject({ failed: 0, left: 1 });
    await query("UPDATE broadcast_messages SET status = 'cancelled' WHERE mailing_id = $1", [down]);

    // Gmail down: nothing more goes this run, and its copies wait for the next, none failed.
    recordGmail(() => new HttpResponse("Down", { status: 500 }));
    await addFollower("usr-sam", "sam@example.com", "Sam");
    await broadcast();
    await startDueBroadcasts();
    expect(await inRun(() => sendDueBroadcasts(LATER, 0))).toMatchObject({ sent: 0, failed: 0, left: 2 });
    const sams = async () =>
      (await copies()).filter((copy) => copy.address === "sam@example.com").map((copy) => copy.status);
    expect(await sams()).toEqual(["scheduled"]);
    // Nor does Gmail refusing the account, at a quota of its API, which the next copy would meet too.
    await rested();
    const refused = recordGmail(() => new HttpResponse("Quota", { status: 403 }));
    expect(await inRun(() => sendDueBroadcasts(LATER, 0))).toMatchObject({ sent: 0, failed: 0, left: 2 });
    expect(refused).toHaveLength(1);
    expect(await sams()).toEqual(["scheduled"]);
  });

  it("fails nobody when Postmark won't send from our account, or has no token of ours, as every copy would fail the same", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const name of ["jane", "sam", "pat"]) await addFollower(`usr-${name}`, `${name}@example.com`, name);
    await pulled();
    const id = await broadcast("email:events:yes", "postmark");
    await startDueBroadcasts();
    const statuses = async () => (await copies()).map((copy) => copy.status);
    // Postmark's answers for an account it hasn't approved yet, each a 422 with its own code.
    for (const [ErrorCode, Message] of [
      [412, "While your account is pending approval, all recipient addresses must share the same domain as the From"],
      [413, "This account is not approved to send email."],
    ] as const) {
      server.use(http.post(POSTMARK, () => HttpResponse.json({ ErrorCode, Message }, { status: 422 })));
      expect(await inRun(() => sendDueBroadcasts(LATER))).toMatchObject({ sent: 0, failed: 0, left: 3 });
      expect(await statuses()).toEqual(["scheduled", "scheduled", "scheduled"]);
      await rested();
    }
    // Our token not set at all: nothing is asked of Postmark, and nobody is failed.
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "");
    expect(await inRun(() => sendDueBroadcasts(LATER))).toMatchObject({ sent: 0, failed: 0, left: 3 });
    expect(await statuses()).toEqual(["scheduled", "scheduled", "scheduled"]);
    // Each try counts towards stopping it, as none would ever go till someone fixes the account.
    expect(await query("SELECT failed_in_a_row AS n FROM mailings WHERE id = $1", [id])).toEqual([{ n: 3 }]);
  });

  it("fails a copy Gmail refuses for itself and goes on with the rest, as one address's trouble is its own", async () => {
    let tries = 0;
    const gmail = recordGmail(() => (++tries === 1 ? new HttpResponse("Bad", { status: 400 }) : undefined));
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam" },
      { id: "usr-pat", email: "pat@example.com", name: "Pat" },
    ]);
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    expect(await inRun(() => sendDueBroadcasts(LATER, 0))).toMatchObject({ sent: 2, failed: 1, left: 0 });
    expect(gmail).toHaveLength(3);
    expect((await stateOf(id)).state).toBe("sent");
  });

  it("rests a broadcast two of whose copies fail in a row, so nothing that fails every copy fails everyone", async () => {
    const refused = recordGmail(() => new HttpResponse("Bad", { status: 400 }));
    for (const name of ["jane", "sam", "pat", "ann"]) await addFollower(`usr-${name}`, `${name}@example.com`, name);
    await pulled();
    await broadcast();
    await startDueBroadcasts();
    expect(await inRun(() => sendDueBroadcasts(LATER, 0))).toMatchObject({ sent: 0, failed: 2, left: 2 });
    expect((await copies()).map((copy) => copy.status).sort()).toEqual(["failed", "failed", "scheduled", "scheduled"]);
    // Called again at once, as the background function does while anything is sending, it tries no other.
    expect(await inRun(() => sendDueBroadcasts(LATER, 0))).toMatchObject({ sent: 0, failed: 0, left: 2 });
    expect(refused).toHaveLength(2);
    // Another broadcast goes meanwhile.
    const gmail = recordGmail();
    const other = await broadcast();
    await startDueBroadcasts();
    expect(await sendDueBroadcasts(LATER, 0)).toMatchObject({ sent: 4, failed: 0, left: 2 });
    expect((await stateOf(other)).state).toBe("sent");
    // Rested, it goes on with the rest.
    await rested();
    expect(await sendDueBroadcasts(LATER, 0)).toMatchObject({ sent: 2, failed: 0, left: 0 });
    expect(gmail).toHaveLength(6);
  });

  it("stops one whose copies go on failing, five in a row across its rests, telling who scheduled it", async () => {
    const sent = await notifications();
    const refused = recordGmail(() => new HttpResponse("Bad", { status: 400 }));
    for (const name of ["jane", "sam", "pat", "ann", "bo", "cy"]) {
      await addFollower(`usr-${name}`, `${name}@example.com`, name);
    }
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    // Two fail, and it rests; each rest after, one more fails, as the failures go on in a row.
    expect(await inRun(() => sendDueBroadcasts(LATER, 0))).toMatchObject({ failed: 2, left: 4 });
    for (const left of [3, 2]) {
      await rested();
      expect(await inRun(() => sendDueBroadcasts(LATER, 0))).toMatchObject({ failed: 1, left });
      expect((await stateOf(id)).state).toBe("sending");
    }
    // The fifth in a row stops it, and nobody else is tried.
    await rested();
    expect(await inRun(() => sendDueBroadcasts(LATER, 0))).toMatchObject({ failed: 1, left: 0 });
    expect(await stateOf(id)).toMatchObject({ state: "cancelled", reason: "failing", gaveUp: true });
    expect(refused).toHaveLength(5);
    expect((await copies()).map((copy) => copy.status).sort()).toEqual([
      "cancelled",
      "failed",
      "failed",
      "failed",
      "failed",
      "failed",
    ]);
    const words = broadcastsCopy.notifications.broadcastGaveUp;
    expect(sent.at(-1)!.Subject).toBe(words.title.failing("See you there"));
    expect(sent.at(-1)!.TextBody).toContain(gaveUpText("See you there", "failing", 6, "gmail"));
  });

  it("marks one by Postmark sent once every copy has gone, though Postmark has said nothing of them yet", async () => {
    postmark();
    for (const name of ["ann", "bo"]) await addFollower(`usr-${name}`, `${name}@example.com`, name);
    await pulled();
    const id = await broadcast("email:events:yes", "postmark");
    await startDueBroadcasts();
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 2, left: 0 });
    expect(await stateOf(id)).toEqual({ state: "sent", waiting: false, reason: null, gaveUp: false });
  });

  it("never stops one by Postmark for copies it says nothing of, sending the rest and telling nobody", async () => {
    // Every email Postmark takes: the broadcast's copies, and staff's.
    const all = (await notifications()) as (Notification & { MessageStream: string })[];
    await addFollowers(
      ["ann", "bo", "cy", "di", "ed", "fi", "gus"].map((name) => ({
        id: `usr-${name}`,
        email: `${name}@example.com`,
        name,
      })),
    );
    await pulled();
    const id = await broadcast("email:events:yes", "postmark");
    await startDueBroadcasts();
    await sendDueBroadcasts(LATER);
    // Six Postmark took eleven minutes ago and has said nothing of since; one not sent yet, as if its turn hadn't come.
    await query("UPDATE mailings SET state = 'sending' WHERE id = $1", [id]);
    await query(
      "UPDATE broadcast_messages SET sent_at = sent_at - interval '11 minutes' WHERE address <> 'gus@example.com'",
    );
    await query("UPDATE broadcast_messages SET status = 'scheduled', sent_at = NULL WHERE address = 'gus@example.com'");
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 1, left: 0 });
    expect(await stateOf(id)).toEqual({ state: "sent", waiting: false, reason: null, gaveUp: false });
    expect(all.filter((email) => email.MessageStream === "broadcast")).toHaveLength(8);
    expect(all.filter((email) => email.MessageStream !== "broadcast")).toHaveLength(0);
  });

  it("marks one by Gmail sent once every copy has gone, as Gmail says nothing of what arrives", async () => {
    recordGmail();
    await addFollowers(
      ["ann", "bo", "cy", "di", "ed"].map((name) => ({ id: `usr-${name}`, email: `${name}@example.com`, name })),
    );
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    await query("UPDATE mailings SET updated_at = updated_at - interval '1 hour' WHERE id = $1", [id]);
    await sendDueBroadcasts(LATER, 0);
    await query("UPDATE broadcast_messages SET sent_at = sent_at - interval '11 minutes'");
    await sendDueBroadcasts(LATER, 0);
    expect((await stateOf(id)).state).toBe("sent");
  });

  it("sends, on Resume after it kept failing, to those never tried before those refused, so they can't stop it first", async () => {
    await notifications();
    const refused = recordGmail(() => new HttpResponse("Bad", { status: 400 }));
    await addFollowers(
      ["ann", "bo", "cy", "di", "ed", "fi", "gus"].map((name) => ({
        id: `usr-${name}`,
        email: `${name}@example.com`,
        name,
      })),
    );
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    // Five fail, across its rests, and it stops with two never tried.
    await inRun(() => sendDueBroadcasts(LATER, 0));
    for (let rest = 0; rest < 3; rest++) {
      await rested();
      await inRun(() => sendDueBroadcasts(LATER, 0));
    }
    expect((await stateOf(id)).reason).toBe("failing");
    expect(refused).toHaveLength(5);
    const neverTried = await query<{ address: string }>(
      "SELECT address FROM broadcast_messages WHERE status = 'cancelled' ORDER BY id",
    );
    expect(neverTried).toHaveLength(2);
    // Resumed, with Gmail still refusing: the two never tried go first, then the five again.
    expect(await resumeBroadcast(id, "jo@pauseai.uk")).toBe(true);
    const order = recordGmail(() => new HttpResponse("Bad", { status: 400 }));
    await inRun(() => sendDueBroadcasts(LATER, 0));
    expect(order.map((email) => email.headers.get("to")!.match(/<(.*)>/)![1])).toEqual(
      neverTried.map((copy) => copy.address),
    );
  });

  it("rests through Gmail's sending limit however long it lasts, telling staff once after six hours, and goes on after", async () => {
    const sent = await notifications();
    let limited = true;
    const limit = () => new HttpResponse("User-rate limit exceeded (Mail sending)", { status: 429 });
    recordGmail(() => (limited ? limit() : undefined));
    for (const name of ["jane", "sam"]) await addFollower(`usr-${name}`, `${name}@example.com`, name);
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    const heldBack = () =>
      sent.filter((email) => email.Subject === broadcastsCopy.notifications.broadcastHeldBack.title("See you there"));
    // Ten tries, far more than would stop it for failing, and nobody fails.
    for (let tries = 0; tries < 10; tries++) {
      expect(await inRun(() => sendDueBroadcasts(LATER, 0))).toMatchObject({ sent: 0, failed: 0, left: 2 });
      await rested();
    }
    expect(await stateOf(id)).toMatchObject({ state: "sending", gaveUp: false });
    expect(heldBack()).toEqual([]);
    // Six hours on, still at its limit: staff are told, once, of when it began.
    vi.setSystemTime(new Date("2026-11-02T16:18:00Z"));
    await inRun(() => sendDueBroadcasts(LATER, 0));
    await rested();
    await inRun(() => sendDueBroadcasts(LATER, 0));
    expect(heldBack()).toHaveLength(1);
    expect(heldBack()[0].TextBody).toContain(staffTime(new Date("2026-11-02T10:18:00Z"), PAUSEAI_UK_ORGANISATION));
    // Gmail's limit lifts: it goes on, to both, held back no more.
    limited = false;
    await rested();
    expect(await sendDueBroadcasts(LATER, 0)).toMatchObject({ sent: 2, left: 0 });
    expect((await stateOf(id)).state).toBe("sent");
    expect(await query("SELECT held_back_since, held_back_told FROM mailings WHERE id = $1", [id])).toEqual([
      { held_back_since: null, held_back_told: false },
    ]);
  });

  it("counts tries refused till someone fixes the account towards stopping, though nobody is failed", async () => {
    await notifications();
    const tried = recordGmail(() => new HttpResponse("Invalid Credentials", { status: 401 }));
    for (const name of ["jane", "sam"]) await addFollower(`usr-${name}`, `${name}@example.com`, name);
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    await inRun(() => sendDueBroadcasts(LATER, 0));
    for (let rest = 0; rest < 4; rest++) {
      expect((await stateOf(id)).state).toBe("sending");
      await rested();
      await inRun(() => sendDueBroadcasts(LATER, 0));
    }
    expect(tried).toHaveLength(5);
    expect(await stateOf(id)).toMatchObject({ state: "cancelled", reason: "failing", gaveUp: true });
    // Nobody failed: Resume sends to both.
    expect((await copies()).map((copy) => copy.status)).toEqual(["cancelled", "cancelled"]);
  });

  it("never puts back one that may have gone when keeping its failure fails, so it's never sent twice", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    recordGmail(() => HttpResponse.error());
    await addFollower("usr-jane", "jane@example.com", "Jane Smith");
    await pulled();
    await broadcast();
    await startDueBroadcasts();
    await refuseWrites("broadcast_messages", "NEW.status = 'failed'");
    await inRun(() => sendDueBroadcasts(LATER, 0));
    // Left sending, handed over, for a later run to fail as cut off.
    const [{ id, ...copy }] = await query<{ id: number; status: string; handed: boolean }>(
      "SELECT id::int AS id, status, handed_at IS NOT NULL AS handed FROM broadcast_messages",
    );
    expect(copy).toEqual({ status: "sending", handed: true });
    // Said as one that may have gone, not as one that went.
    expect(error.mock.calls.map(([what]) => what)).toContain(broadcastProblems.copyMayHaveGone({ copy: id }).what);
    expect(error.mock.calls.map(([what]) => what)).not.toContain(
      broadcastProblems.copySentUnrecorded({ copy: id }).what,
    );
  });

  it("counts failures in a row only: one that goes between them starts the count again", async () => {
    let tries = 0;
    // Every other try fails, so none fail in a row.
    const gmail = recordGmail(() => (++tries % 2 ? new HttpResponse("Bad", { status: 400 }) : undefined));
    await addFollowers(
      ["jane", "sam", "pat", "ann", "bo", "cy", "di", "ed", "fi", "gus", "hal", "ivy"].map((name) => ({
        id: `usr-${name}`,
        email: `${name}@example.com`,
        name,
      })),
    );
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    expect(await inRun(() => sendDueBroadcasts(LATER, 0))).toMatchObject({ sent: 6, failed: 6, left: 0 });
    expect(gmail).toHaveLength(12);
    expect((await stateOf(id)).state).toBe("sent");
  });

  it("sends to an address CiviCRM says it hasn't checked, as it may not look everyone up yet: our own records stand", async () => {
    const gmail = recordGmail();
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam" },
    ]);
    server.use(
      http.post(CHECK, () =>
        HttpResponse.json({
          values: [
            { email: "jane@example.com", block: "unchecked" },
            { email: "sam@example.com", block: "none" },
          ],
        }),
      ),
    );
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    expect(await sendDueBroadcasts(LATER, 0)).toEqual({ sent: 2, skipped: 0, failed: 0, waiting: 0, left: 0 });
    expect(gmail).toHaveLength(2);
    expect(await query("SELECT 1 FROM opt_outs")).toEqual([]);
    expect(await stateOf(id)).toEqual({ state: "sent", waiting: false, reason: null, gaveUp: false });
  });

  it("waits, failing none, when CiviCRM's answer leaves an address out, which it says it never does", async () => {
    await notifications();
    const gmail = recordGmail();
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam" },
    ]);
    server.use(http.post(CHECK, () => HttpResponse.json({ values: [{ email: "jane@example.com", block: "none" }] })));
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    const { run, problems } = await inRun(async (r) => ({
      run: await sendDueBroadcasts(LATER, 0),
      problems: r.problems,
    }));
    expect(run).toEqual({ sent: 0, skipped: 0, failed: 0, waiting: 1, left: 2 });
    expect(gmail).toEqual([]);
    expect(problems.map((p) => p.what)).toEqual([broadcastProblems.civicrmCheckFailed().what]);
    expect(await stateOf(id)).toEqual({ state: "sending", waiting: true, reason: "civicrm", gaveUp: false });
  });

  it("sends to someone with no name by their address alone", async () => {
    const gmail = recordGmail();
    await addFollower("usr-nobody", "nobody@example.com", "");
    await pulled();
    await broadcast();
    await startDueBroadcasts();
    expect(await query("SELECT merge_values -> 'name' AS name FROM broadcast_messages")).toEqual([{ name: null }]);
    await sendDueBroadcasts(LATER, 0);
    expect(gmail.map((email) => email.headers.get("to"))).toEqual(["nobody@example.com"]);
  });

  it("puts back copies whose email can't be made, so they go next run, reporting it, failing none", async () => {
    const gmail = recordGmail();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam" },
    ]);
    await pulled();
    await broadcast();
    await startDueBroadcasts();
    // A build that doesn't know its own address can't make the unsubscribe link, so nothing goes.
    vi.stubEnv("SITE_ORIGIN", "");
    expect(await inRun(() => sendDueBroadcasts(LATER, 0))).toMatchObject({ sent: 0, failed: 0, left: 2 });
    expect((await copies()).map((copy) => copy.status)).toEqual(["scheduled", "scheduled"]);
    expect(gmail).toEqual([]);
    const [{ first }] = await query<{ first: number }>("SELECT min(id)::int AS first FROM broadcast_messages");
    expect(error.mock.calls.map(([what]) => what)).toContain(broadcastProblems.copyNotSentYet({ copy: first }).what);
    vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
    expect(await sendDueBroadcasts(LATER, 0)).toMatchObject({ sent: 2, left: 0 });
  });

  it("leaves a copy that went sending when keeping it fails, reporting it, so it's never sent again", async () => {
    const gmail = recordGmail();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await addFollower("usr-jane", "jane@example.com", "Jane Smith");
    await pulled();
    await broadcast();
    await startDueBroadcasts();
    await refuseWrites("broadcast_messages", "NEW.status = 'sent'");
    expect(await inRun(() => sendDueBroadcasts(LATER, 0))).toMatchObject({ sent: 0, failed: 0 });
    expect(gmail).toHaveLength(1);
    expect((await copies()).map((copy) => copy.status)).toEqual(["sending"]);
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM broadcast_messages");
    expect(error.mock.calls.map(([what]) => what)).toContain(broadcastProblems.copySentUnrecorded({ copy: id }).what);
  });

  it("puts back a copy that didn't go when keeping that fails, so it's tried again", async () => {
    recordGmail(() => new HttpResponse("Bad", { status: 400 }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await addFollower("usr-jane", "jane@example.com", "Jane Smith");
    await pulled();
    await broadcast();
    await startDueBroadcasts();
    await refuseWrites("broadcast_messages", "NEW.status = 'failed'");
    expect(await inRun(() => sendDueBroadcasts(LATER, 0))).toMatchObject({ sent: 0, failed: 0, left: 1 });
    expect((await copies()).map((copy) => copy.status)).toEqual(["scheduled"]);
  });

  it("sends by Gmail no more than hello@ can today, and the rest the next day", async () => {
    const gmail = recordGmail();
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam" },
    ]);
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    await sentToday(1799);
    expect(await sendDueBroadcasts(LATER, 0)).toEqual({ sent: 1, skipped: 0, failed: 0, waiting: 0, left: 1 });
    expect(await sendDueBroadcasts(LATER, 0)).toMatchObject({ sent: 0, left: 1 });
    expect((await stateOf(id)).state).toBe("sending");
    // A day on, what it sent today no longer counts.
    await query("UPDATE sends SET at = at - interval '1 day'");
    expect(await sendDueBroadcasts(LATER, 0)).toMatchObject({ sent: 1, left: 0 });
    expect(gmail).toHaveLength(2);
    expect((await stateOf(id)).state).toBe("sent");
  });

  it("sends none by Gmail while hello@'s isn't connected, and fails none, counting it as waiting", async () => {
    const gmail = recordGmail();
    await addFollower("usr-jane", "jane@example.com", "Jane Smith");
    await pulled();
    await broadcast();
    await startDueBroadcasts();
    await query("DELETE FROM gmail_connections");
    expect(await sendDueBroadcasts(LATER, 0)).toEqual({ sent: 0, skipped: 0, failed: 0, waiting: 1, left: 1 });
    expect(gmail).toEqual([]);
  });

  it("stops one that hasn't all gone seven days after its time, not before, telling who it didn't reach and why", async () => {
    const sent = await notifications();
    recordGmail();
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam" },
    ]);
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    await sentToday(1799);
    await sendDueBroadcasts(LATER, 0);
    // Three days on, though one waiting for CiviCRM would stop, it goes on.
    vi.setSystemTime(new Date("2026-11-05T09:00:00Z"));
    expect(await sendDueBroadcasts(LATER, 0)).toMatchObject({ sent: 0, left: 1 });
    expect((await stateOf(id)).state).toBe("sending");
    vi.setSystemTime(new Date("2026-11-09T09:00:00Z"));
    expect(await sendDueBroadcasts(LATER, 0)).toMatchObject({ sent: 0, left: 0 });
    expect(await stateOf(id)).toEqual({ state: "cancelled", waiting: true, reason: "limit", gaveUp: true });
    expect((await copies()).map((copy) => copy.status).sort()).toEqual(["cancelled", "sent"]);
    expect(sent.at(-1)!.TextBody).toContain(gaveUpText("See you there", "limit", 1, "gmail"));
  });

  it("stops one at its own finish, sooner than seven days, and one never started by then", async () => {
    const sent = await notifications();
    recordGmail();
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam" },
    ]);
    await pulled();
    const id = await broadcast();
    await query("UPDATE mailings SET finish_minutes = 24 * 60 WHERE id = $1", [id]);
    await startDueBroadcasts();
    await sentToday(1799);
    await sendDueBroadcasts(LATER, 0);
    vi.setSystemTime(new Date("2026-11-03T09:00:00Z"));
    await sendDueBroadcasts(LATER, 0);
    expect(await stateOf(id)).toMatchObject({ state: "cancelled", reason: "limit", gaveUp: true });
    expect(sent.at(-1)!.Subject).toBe(broadcastsCopy.notifications.broadcastGaveUp.title["limit"]("See you there"));
    // Scheduled, it never started by its finish, so it stopped trying with it.
    const late = await broadcast();
    await query("UPDATE mailings SET finish_minutes = 15 WHERE id = $1", [late]);
    expect(await startDueBroadcasts()).toEqual([]);
    expect(await stateOf(late)).toMatchObject({ state: "cancelled", reason: "limit", gaveUp: true });
    // Waiting for CiviCRM when it did, that's why.
    const waited = await broadcast();
    await query("UPDATE mailings SET finish_minutes = 15, waiting_since = $2, wait_reason = 'pull' WHERE id = $1", [
      waited,
      DUE,
    ]);
    expect(await startDueBroadcasts()).toEqual([]);
    expect(await stateOf(waited)).toMatchObject({ state: "cancelled", reason: "late", gaveUp: true });
  });

  it("stops one whose seven days run out while CiviCRM is down, saying CiviCRM is why, not its size", async () => {
    const sent = await notifications();
    recordGmail();
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam" },
    ]);
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    await sentToday(1799);
    await sendDueBroadcasts(LATER, 0);
    // Six days on, CiviCRM goes down, a day before its seven are up.
    vi.setSystemTime(new Date("2026-11-08T09:00:00Z"));
    await query("UPDATE sends SET at = at - interval '2 days'");
    server.use(http.post(CHECK, () => new HttpResponse("Down", { status: 503 })));
    await inRun(() => sendDueBroadcasts(LATER, 0));
    expect(await stateOf(id)).toEqual({ state: "sending", waiting: true, reason: "civicrm", gaveUp: false });
    // The email says it stops when its seven days are up, as that's before its three days of waiting are.
    expect(sent.at(-1)!.TextBody).toContain(staffTime(new Date("2026-11-09T09:00:00Z"), PAUSEAI_UK_ORGANISATION));
    // Its seven days are up: it stops then, though it hasn't waited three, and CiviCRM is why.
    vi.setSystemTime(new Date("2026-11-09T09:00:00Z"));
    await inRun(() => sendDueBroadcasts(LATER, 0));
    expect(await stateOf(id)).toEqual({ state: "cancelled", waiting: true, reason: "late", gaveUp: true });
    const words = broadcastsCopy.notifications.broadcastGaveUp;
    expect(sent.at(-1)!.Subject).toBe(words.title.late("See you there"));
    expect(sent.at(-1)!.TextBody).toContain(gaveUpText("See you there", "late", 1, "gmail"));
  });

  it("puts back the copies it took and has no time left to send", async () => {
    const until = Date.now() + 60_000;
    // Sending the first takes the run past its time.
    const gmail = recordGmail(() => {
      vi.setSystemTime(new Date(until));
      return undefined;
    });
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam" },
    ]);
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    expect(await sendDueBroadcasts(until, 0)).toEqual({ sent: 1, skipped: 0, failed: 0, waiting: 0, left: 1 });
    expect(gmail).toHaveLength(1);
    expect((await copies()).map((copy) => copy.status).sort()).toEqual(["scheduled", "sent"]);
    expect((await stateOf(id)).state).toBe("sending");
  });

  it("stops sending at the run's end, leaving the rest for the next", async () => {
    recordGmail();
    await addFollower("usr-jane", "jane@example.com", "Jane Smith");
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    expect(await sendDueBroadcasts(0)).toEqual({ sent: 0, skipped: 0, failed: 0, waiting: 0, left: 1 });
    expect((await stateOf(id)).state).toBe("sending");
  });

  it("fails, not sends again, a copy a run handed to its channel and stopped before keeping the answer; one it only took goes", async () => {
    const gmail = recordGmail();
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam" },
      { id: "usr-pat", email: "pat@example.com", name: "Pat" },
    ]);
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    // A run took Jane's copy and Pat's, handed Jane's to Gmail, and stopped; another is taking Sam's now.
    await query(
      `UPDATE broadcast_messages SET status = 'sending',
         handed_at = CASE address WHEN 'jane@example.com' THEN now() - interval '40 minutes' END,
         sending_since = now() - CASE address WHEN 'sam@example.com' THEN interval '1 minute' ELSE interval '40 minutes' END`,
    );
    expect(await sendDueBroadcasts(LATER, 0)).toEqual({ sent: 1, skipped: 0, failed: 1, waiting: 0, left: 0 });
    expect(gmail.map((email) => email.headers.get("to"))).toEqual(['"Pat" <pat@example.com>']);
    expect((await copies()).map((copy) => [copy.address, copy.status])).toEqual([
      ["jane@example.com", "failed"],
      ["pat@example.com", "sent"],
      ["sam@example.com", "sending"],
    ]);
    expect((await stateOf(id)).state).toBe("sending");
  });

  it("sends a copy Gmail couldn't take once, though a later run took it and stopped before reaching it", async () => {
    recordGmail(() => new HttpResponse("Down", { status: 500 }));
    await addFollower("usr-jane", "jane@example.com", "Jane Smith");
    await pulled();
    await broadcast();
    await startDueBroadcasts();
    await inRun(() => sendDueBroadcasts(LATER, 0));
    // Put back, it's as one never handed over.
    expect(await query("SELECT status, handed_at FROM broadcast_messages")).toEqual([
      { status: "scheduled", handed_at: null },
    ]);
    await query("UPDATE broadcast_messages SET status = 'sending', sending_since = now() - interval '40 minutes'");
    await rested();
    const gmail = recordGmail();
    expect(await sendDueBroadcasts(LATER, 0)).toMatchObject({ sent: 1, failed: 0 });
    expect(gmail).toHaveLength(1);
  });

  it("cancels, not sends, a copy a stopped run only took, when its broadcast has been stopped since", async () => {
    const gmail = recordGmail();
    await addFollower("usr-jane", "jane@example.com", "Jane Smith");
    await pulled();
    const id = await broadcast();
    await startDueBroadcasts();
    await query("UPDATE broadcast_messages SET status = 'sending', sending_since = now() - interval '40 minutes'");
    await query("UPDATE mailings SET state = 'cancelled' WHERE id = $1", [id]);
    expect(await sendDueBroadcasts(LATER, 0)).toMatchObject({ sent: 0, failed: 0, left: 0 });
    expect((await copies()).map((copy) => copy.status)).toEqual(["cancelled"]);
    expect(gmail).toEqual([]);
  });

  it("sends one to the newsletter's and events' yeses both under whichever each said yes to", async () => {
    const gmail = recordGmail();
    await addFollower("usr-jane", "jane@example.com", "Jane Smith");
    await addRow("form_entries", {
      form: "march-2026-11",
      name: "Sam",
      email: "sam@example.com",
      contact_consent: true,
    });
    await pulled();
    await broadcast(["email:newsletter:yes", "email:events:yes"]);
    await startDueBroadcasts();
    await sendDueBroadcasts(LATER, 0);
    expect((await copies()).map((copy) => [copy.address, copy.topics])).toEqual([["jane@example.com", ["events"]]]);
    expect(gmail).toHaveLength(1);
  });
});

describeWithDatabase("sending texts", () => {
  useTestDatabase();
  beforeEach(() => {
    vi.stubEnv("WHATSAPP_TOKEN", "token");
    vi.stubEnv("WHATSAPP_ACCOUNT_ID", "fixture-account");
  });

  const SEND = /graph\.facebook\.com\/.*\/messages$/;

  /** A text to events' yeses by text, due at DUE, on an approved template, or one `status` says; its ID. */
  async function text(status = "approved"): Promise<number> {
    const id = (await createBroadcastDraft("jo@pauseai.uk", { contact: "text:events:yes" }))!;
    const template = await addTemplate("March day", { status });
    await query("UPDATE whatsapp_template_variants SET meta_name = 'march_day_' || id WHERE id = $1", [
      (await variantsOf(template)).first,
    ]);
    await query(
      `UPDATE mailings SET title = 'March day', body = $2, due_at = $3, state = 'scheduled', sent_from = '+447700900000',
         from_name = 'PauseAI UK', template_id = $4
       WHERE id = $1`,
      [id, JSON.stringify(EVENT_WORDS), DUE, template],
    );
    await scheduledBySam(id);
    return id;
  }

  /** WhatsApp answering each send as `answer` says, by number; each send it got. */
  function whatsApp(answer: (to: string) => Response | undefined = () => undefined) {
    const sent: { to: string; template: { name: string; components: unknown[] } }[] = [];
    server.use(
      http.post(SEND, async ({ request }) => {
        const body = (await request.json()) as (typeof sent)[number];
        sent.push(body);
        return answer(body.to) ?? HttpResponse.json({ messages: [{ id: `wamid.${body.to}` }] });
      }),
    );
    return sent;
  }

  /** WhatsApp refusing a send with error `code`. */
  const refused = (code: number) => HttpResponse.json({ error: { code, message: "Refused" } }, { status: 400 });

  it("go by WhatsApp, the template filled in for each, and wait where nothing sends them", async () => {
    await addFollower("usr-jane", "jane@example.com", "Jane Smith", { phone: "+447700900123" });
    const id = await text();
    // As an email does, it waits for a CiviCRM pull.
    expect(await startDueBroadcasts()).toEqual([]);
    expect((await stateOf(id)).reason).toBe("pull");
    await pulled();
    expect(await startDueBroadcasts()).toEqual([id]);
    vi.stubEnv("WHATSAPP_TOKEN", "");
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 0, waiting: 1 });
    vi.stubEnv("WHATSAPP_TOKEN", "token");
    // One whose words can't be made goes back, to go next run.
    vi.spyOn(console, "error").mockImplementation(() => {});
    const values = await query("SELECT id, merge_values FROM broadcast_messages");
    await query("UPDATE broadcast_messages SET merge_values = NULL");
    expect(await inRun(() => sendDueBroadcasts(LATER))).toMatchObject({ sent: 0, failed: 0, left: 1 });
    await query("UPDATE broadcast_messages SET merge_values = $1", [values[0].merge_values]);
    const sent = whatsApp();
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 1, waiting: 0 });
    expect(sent).toEqual([
      expect.objectContaining({
        to: "447700900123",
        template: {
          name: expect.stringMatching(/^march_day_\d+$/),
          language: { code: "en_GB" },
          components: [{ type: "body", parameters: [{ type: "text", parameter_name: "first_name", text: "Jane" }] }],
        },
      }),
    ]);
    expect(
      await query(`SELECT s.purpose, s.from_address AS from, s.address, s.message_id AS id
                   FROM sends s JOIN broadcast_messages c ON c.id = s.broadcast_message_id`),
    ).toEqual([{ purpose: "broadcast", from: "+447700900000", address: "+447700900123", id: "wamid.447700900123" }]);
    expect((await stateOf(id)).state).toBe("sent");
  });

  it("text an event message to the numbers given by those going, but for one not on WhatsApp, asking CiviCRM nothing", async () => {
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith", phone: "+447700900123" },
      { id: "usr-bo", email: "bo@example.com", name: "Bo Kim", phone: "+447700900126" },
    ]);
    // Stopped every text, which an event message goes past.
    await recordOptOut({
      address: "+447700900123",
      list: "all",
      way: "text",
      source: "whatsapp",
      sourceRef: "x",
      unsubscribedAt: new Date(),
    });
    const sent = whatsApp();
    const id = await text();
    await query(
      `UPDATE mailings SET topic = NULL, to_going = true, filter = '{"list": "supporters", "params": {"event": "evt-1"}}' WHERE id = $1`,
      [id],
    );
    expect(await startDueBroadcasts()).toEqual([id]);
    await addRow("whatsapp_unreachable", { number: "+447700900126" });
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 1, skipped: 1 });
    expect(sent.map((one) => one.to)).toEqual(["447700900123"]);
    expect(await copies()).toMatchObject([
      { address: "+447700900123", status: "sent" },
      { address: "+447700900126", status: "skipped", skip: "not-on-whatsapp" },
    ]);
  });

  it("checks each number just before it goes: an opt-out since, CiviCRM's Do not SMS, or not on WhatsApp skips it", async () => {
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith", phone: "+447700900123" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam Jones", phone: "+447700900124" },
      { id: "usr-ann", email: "ann@example.com", name: "Ann Lee", phone: "+447700900125" },
      { id: "usr-bo", email: "bo@example.com", name: "Bo Kim", phone: "+447700900126" },
    ]);
    let asked: unknown;
    server.use(
      http.post(CHECK, async ({ request }) => {
        asked = JSON.parse(new URLSearchParams(await request.text()).get("params")!);
        return HttpResponse.json({
          values: (asked as { phone: string[] }).phone.map((phone) => ({
            phone,
            do_not_phone: false,
            do_not_sms: phone === "+447700900124",
          })),
        });
      }),
    );
    whatsApp();
    await pulled();
    await text();
    await startDueBroadcasts();
    await recordOptOut({
      address: "+447700900125",
      list: "events",
      way: "text",
      source: "staff",
      sourceRef: "told",
      unsubscribedAt: new Date(),
      recordedBy: "jo@pauseai.uk",
      how: "At the march",
    });
    await addRow("whatsapp_unreachable", { number: "+447700900126" });
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 1, skipped: 3 });
    expect((asked as { phone: string[] }).phone.toSorted()).toEqual([
      "+447700900123",
      "+447700900124",
      "+447700900126",
    ]);
    expect(await copies()).toMatchObject([
      { address: "+447700900123", status: "sent" },
      { address: "+447700900124", status: "skipped", skip: "suppressed" },
      { address: "+447700900125", status: "skipped", skip: "unsubscribed" },
      { address: "+447700900126", status: "skipped", skip: "not-on-whatsapp" },
    ]);
    // CiviCRM's flag is CiviCRM's: none of ours is kept for it.
    expect(await query("SELECT 1 FROM opt_outs WHERE address = '+447700900124'")).toEqual([]);
  });

  it("keeps what WhatsApp refuses: not on WhatsApp, stopped, held a day, too fast for now, or failed", async () => {
    for (const [n, user] of ["jane", "sam", "ann", "bo", "cy"].entries()) {
      await addFollower(`usr-${user}`, `${user}@example.com`, `${user} Smith`, { phone: `+44770090012${n}` });
    }
    const codes: Record<string, number> = {
      "447700900120": 131026,
      "447700900121": 131050,
      "447700900122": 131049,
      "447700900124": 131000,
    };
    whatsApp((to) => (codes[to] ? refused(codes[to]) : undefined));
    await pulled();
    const id = await text();
    await startDueBroadcasts();
    // The one that fails doesn't hold up the rest.
    expect(await inRun(() => sendDueBroadcasts(LATER))).toMatchObject({ sent: 1, skipped: 2, failed: 1 });
    expect(await copies()).toMatchObject([
      { address: "+447700900120", status: "skipped", skip: "not-on-whatsapp" },
      { address: "+447700900121", status: "skipped", skip: "unsubscribed" },
      { address: "+447700900122", status: "scheduled" },
      { address: "+447700900123", status: "sent" },
      { address: "+447700900124", status: "failed" },
    ]);
    expect(await query("SELECT number FROM whatsapp_unreachable")).toEqual([{ number: "+447700900120" }]);
    // The stop is of every text, by WhatsApp, and stays ours: CiviCRM isn't told.
    expect(await query("SELECT list, source FROM opt_outs WHERE address = '+447700900121' ORDER BY list")).toEqual([
      { list: "all", source: "whatsapp" },
    ]);
    expect(await query("SELECT 1 FROM civicrm_updates")).toEqual([]);
    // The one held goes no sooner than a day from now, as one never handed over.
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 0, left: 1 });
    expect((await stateOf(id)).state).toBe("sending");
    expect(await query("SELECT handed_at FROM broadcast_messages WHERE address = '+447700900122'")).toEqual([
      { handed_at: null },
    ]);
    // WhatsApp saying too many too fast puts it back, and the text rests.
    await query("UPDATE broadcast_messages SET not_before = now() WHERE address = '+447700900122'");
    codes["447700900122"] = 130429;
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 0, failed: 0, left: 1 });
    delete codes["447700900122"];
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 0, left: 1 });
    await rested();
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 1, left: 0 });
  });

  it("sends no more than our number's daily limit, and the rest the next day", async () => {
    const jane = await addFollower("usr-jane", "jane@example.com", "Jane Smith", { phone: "+447700900123" });
    whatsApp();
    await pulled();
    // Texts to the fixture number's limit, 250 people, in the last day.
    const earlier = await text();
    await query(
      `WITH earlier AS (
         INSERT INTO mailings (title, subject, audience, channel, provider, topic, filter, body, created_by, sent_from,
           from_name, due_at, state, template_id)
         SELECT title, subject, audience, channel, provider, topic, filter, body, created_by, sent_from, from_name, due_at,
           'sent', template_id
         FROM mailings, generate_series(1, 250) WHERE id = $1 RETURNING id)
       INSERT INTO broadcast_messages (mailing_id, supporter_id, status, sent_at, address)
       SELECT id, $2, 'sent', now() - interval '1 hour', '+4477009' || lpad(id::text, 5, '0') FROM earlier`,
      [earlier, jane],
    );
    await query("DELETE FROM mailings WHERE id = $1", [earlier]);
    await text();
    await startDueBroadcasts();
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 0, left: 1 });
    await query("UPDATE broadcast_messages SET sent_at = now() - interval '2 days' WHERE address LIKE '+4477009%'");
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 1, left: 0 });
  });

  it("stops one that hasn't all gone seven days after its time, saying our number's daily limit is why, not Gmail's", async () => {
    await addFollower("usr-jane", "jane@example.com", "Jane Smith", { phone: "+447700900123" });
    const sent = await notifications();
    whatsApp();
    await pulled();
    await text();
    await startDueBroadcasts();
    vi.setSystemTime(new Date("2026-11-09T09:00:00Z"));
    await pulled();
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 0, left: 0 });
    const words = broadcastsCopy.notifications.broadcastGaveUp;
    const told = sent.find((email) => email.Subject === words.title.limit("March day"))!;
    expect(told.TextBody).toContain(gaveUpText("March day", "limit", 1, "whatsapp"));
    expect(told.TextBody).not.toContain(PROVIDERS.gmail.words.stopped);
  });

  it("waits past its time for WhatsApp to approve its template, telling staff once, then goes at once", async () => {
    await addFollower("usr-jane", "jane@example.com", "Jane Smith", { phone: "+447700900123" });
    const sent = await notifications();
    const texted = whatsApp();
    await pulled();
    const id = await text("pending");
    expect(await startDueBroadcasts()).toEqual([]);
    expect(await stateOf(id)).toEqual({ state: "scheduled", waiting: true, reason: "approval", gaveUp: false });
    const words = broadcastsCopy.notifications.broadcastWaiting;
    const told = sent.filter((email) => email.Subject === words.title("March day"));
    expect(told).toHaveLength(1);
    // It's waited for till it stops trying, seven days after its time.
    expect(told[0].TextBody).toContain(
      [
        words.detail.approval("March day"),
        "",
        ...words.extra.approval(staffTime(new Date("2026-11-09T09:00:00Z"), PAUSEAI_UK_ORGANISATION)),
        "",
        `${broadcastsCopy.notifications.seeBroadcast}: https://pauseai.uk/staff/supporters/broadcasts/${id}`,
      ].join("\n"),
    );
    // Days on, still waiting, it says nothing more, and doesn't stop as a wait for CiviCRM would.
    vi.setSystemTime(new Date("2026-11-06T10:18:00Z"));
    await pulled();
    expect(await startDueBroadcasts()).toEqual([]);
    expect(sent.filter((email) => email.Subject === words.title("March day"))).toHaveLength(1);
    // Approved, it waits for nothing, and goes.
    await query("UPDATE whatsapp_template_variants SET status = 'approved', approved_at = now()");
    expect(await startDueBroadcasts()).toEqual([id]);
    expect(await stateOf(id)).toEqual({ state: "sending", waiting: false, reason: null, gaveUp: false });
    await sendDueBroadcasts(LATER);
    expect(texted).toHaveLength(1);
  });

  it("waits afresh for a CiviCRM pull once its template is approved, telling staff of that", async () => {
    await addFollower("usr-jane", "jane@example.com", "Jane Smith", { phone: "+447700900123" });
    const sent = await notifications();
    const id = await text("pending");
    expect(await startDueBroadcasts()).toEqual([]);
    await query("UPDATE whatsapp_template_variants SET status = 'approved', approved_at = now()");
    expect(await startDueBroadcasts()).toEqual([]);
    expect(await stateOf(id)).toMatchObject({ state: "scheduled", waiting: true, reason: "pull" });
    expect(sent.filter((email) => email.Subject.startsWith("Not sent yet"))).toHaveLength(2);
  });

  it("never sends one WhatsApp hasn't approved by when it stops trying, telling its watchers", async () => {
    await addFollower("usr-jane", "jane@example.com", "Jane Smith", { phone: "+447700900123" });
    const sent = await notifications();
    await pulled();
    const id = await text("pending");
    await query("UPDATE mailings SET finish_minutes = 120 WHERE id = $1", [id]);
    expect(await startDueBroadcasts()).toEqual([]);
    vi.setSystemTime(new Date("2026-11-02T11:03:00Z"));
    expect(await startDueBroadcasts()).toEqual([]);
    expect(await stateOf(id)).toEqual({ state: "cancelled", waiting: true, reason: "approval", gaveUp: true });
    const words = broadcastsCopy.notifications.broadcastGaveUp;
    const told = sent.find((email) => email.Subject === words.title.approval("March day"))!;
    expect(told.TextBody).toContain(words.whyApproval);
    expect(await copies()).toEqual([]);
  });

  it("asks WhatsApp nothing for a text that's resting", async () => {
    await addFollower("usr-jane", "jane@example.com", "Jane Smith", { phone: "+447700900123" });
    await pulled();
    const id = await text();
    await startDueBroadcasts();
    await query("UPDATE mailings SET try_failed_at = now() WHERE id = $1", [id]);
    const asked: string[] = [];
    server.use(
      http.get(/graph\.facebook\.com\/.*phone_numbers/, ({ request }) => {
        asked.push(request.url);
        return HttpResponse.json({ data: [] });
      }),
    );
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 0, left: 1 });
    expect(asked).toEqual([]);
  });

  it("stops one whose template WhatsApp has paused, telling its watchers", async () => {
    await addFollower("usr-jane", "jane@example.com", "Jane Smith", { phone: "+447700900123" });
    const sent = await notifications();
    await pulled();
    const id = await text("paused");
    await startDueBroadcasts();
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 0 });
    expect(await stateOf(id)).toMatchObject({ state: "cancelled", gaveUp: true, reason: "template" });
    expect(sent.map((email) => email.Subject)).toContain(
      broadcastsCopy.notifications.broadcastGaveUp.title["template"]("March day"),
    );
  });

  it("rests a text two of whose copies WhatsApp fails in a row, so nothing that fails every copy fails everyone", async () => {
    for (const [n, user] of ["jane", "sam", "ann", "bo"].entries()) {
      await addFollower(`usr-${user}`, `${user}@example.com`, `${user} Smith`, { phone: `+44770090012${n}` });
    }
    const tried = whatsApp(() => refused(131000));
    await pulled();
    await text();
    await startDueBroadcasts();
    expect(await inRun(() => sendDueBroadcasts(LATER))).toMatchObject({ sent: 0, failed: 2, left: 2 });
    // Called again at once, it tries no other.
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 0, failed: 0, left: 2 });
    expect(tried).toHaveLength(2);
    // Rested, it goes on with the rest.
    const sent = whatsApp();
    await rested();
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 2, failed: 0, left: 0 });
    expect(sent).toHaveLength(2);
  });

  it("fails, never sends again, one whose send to WhatsApp broke off, as WhatsApp may have taken it", async () => {
    await addFollower("usr-jane", "jane@example.com", "Jane Smith", { phone: "+447700900123" });
    whatsApp(() => HttpResponse.error());
    await pulled();
    await text();
    await startDueBroadcasts();
    const { run, problems } = await inRun(async (r) => ({ run: await sendDueBroadcasts(LATER), problems: r.problems }));
    expect(run).toMatchObject({ sent: 0, failed: 1, left: 0 });
    expect(await copies()).toMatchObject([{ address: "+447700900123", status: "failed" }]);
    expect(problems.map((p) => p.what)).toEqual([broadcastProblems.textNotSent({ purpose: "broadcast" }).what]);
    // Kept as cut off, so Resume never sends it again.
    expect(await query("SELECT details FROM send_events WHERE kind = 'failed'")).toEqual([
      { details: { unfinished: true } },
    ]);
  });

  it("fails, not sends again, one a run handed to WhatsApp and stopped before keeping the answer; one it only took goes", async () => {
    await addFollowers([
      { id: "usr-jane", email: "jane@example.com", name: "Jane Smith", phone: "+447700900123" },
      { id: "usr-sam", email: "sam@example.com", name: "Sam Jones", phone: "+447700900124" },
    ]);
    const sent = whatsApp();
    await pulled();
    await text();
    await startDueBroadcasts();
    // A run took both, handed Jane's to WhatsApp, and stopped.
    await query(
      `UPDATE broadcast_messages SET status = 'sending', sending_since = now() - interval '40 minutes',
         handed_at = CASE address WHEN '+447700900123' THEN now() - interval '40 minutes' END`,
    );
    expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 1, failed: 1, left: 0 });
    expect(sent.map((one) => one.to)).toEqual(["447700900124"]);
    expect(await copies()).toMatchObject([
      { address: "+447700900123", status: "failed" },
      { address: "+447700900124", status: "sent" },
    ]);
  });

  describe("with a second version", () => {
    const PLACE = { name: "Parliament Square", address: "London SW1P 3JX", latitude: 51.5, longitude: -0.127 };

    /** Jane, registered for evt-1, and Sam, registered for evt-2 as well, who meets the second version's condition. */
    async function janeAndSam(): Promise<void> {
      await addFollowers([
        { id: "usr-jane", email: "jane@example.com", name: "Jane Smith", phone: "+447700900123" },
        { id: "usr-sam", email: "sam@example.com", name: "Sam Jones", phone: "+447700900124" },
      ]);
      await importFromLuma({
        events: [
          lumaEvent(
            "evt-2",
            "evt-2",
            "2026-10-08T18:00:00Z",
            { city: "London" },
            {
              url: "https://luma.com/evt-2",
              coordinate: { latitude: 51.5, longitude: -0.12 },
              guests: [lumaGuest("evt-2", SAM, "2026-09-21T10:00:00Z")],
            },
          ),
        ],
      });
    }

    /**
     * Gives broadcast `id`'s template a conditional variant, for those registered for evt-2, in `status`, with a
     * place for its header, or with the picture `picture`, which the broadcast shows there; the variant's ID.
     */
    async function versionOf(id: number, status = "approved", picture: string | null = null): Promise<number> {
      const variant = await addVariant("March day, for those who came", {
        status,
        header: picture ? "image" : "location",
      });
      await query("UPDATE whatsapp_template_variants SET meta_name = 'came_' || id WHERE id = $1", [variant]);
      await query(
        `UPDATE whatsapp_templates SET condition = $2, conditional_variant_id = $3
         WHERE id = (SELECT template_id FROM mailings WHERE id = $1)`,
        [id, registeredFor("evt-2"), variant],
      );
      await addRow("broadcast_headers", {
        mailing_id: id,
        variant: "conditional",
        place: picture ? null : PLACE,
        picture_id: picture,
      });
      return variant;
    }

    /** A picture kept for a text's top; its ID. */
    async function aPicture(): Promise<string> {
      const kept = await keepPicture({ type: "image/png", content: Buffer.from([137, 80, 78, 71]) }, "jo@pauseai.uk");
      if (!("id" in kept)) throw new Error("not kept");
      return kept.id;
    }

    it("sends each person the version whose condition they meet, with its place, and everyone else the text's own", async () => {
      await janeAndSam();
      const sent = whatsApp();
      await pulled();
      const id = await text();
      const theirs = await versionOf(id);
      expect(await startDueBroadcasts()).toEqual([id]);
      expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 2, failed: 0, left: 0 });
      const to = (number: string) => sent.find((one) => one.to === number)!.template;
      // Jane gets the text's own, which has no place.
      expect(to("447700900123")).toMatchObject({
        name: expect.stringMatching(/^march_day_\d+$/),
        components: [{ type: "body" }],
      });
      expect(to("447700900124")).toEqual({
        name: `came_${theirs}`,
        language: { code: "en_GB" },
        components: [
          {
            type: "header",
            parameters: [
              {
                type: "location",
                location: { latitude: "51.5", longitude: "-0.127", name: PLACE.name, address: PLACE.address },
              },
            ],
          },
          { type: "body", parameters: [{ type: "text", parameter_name: "first_name", text: "Sam" }] },
        ],
      });
    });

    it("sends the version for those whose MP stands somewhere on an ask, which their copy keeps", async () => {
      await addRow("postcode_places", {
        postcode: "M11AE",
        latitude: 53.4794,
        longitude: -2.2353,
        place: "Manchester",
        region: "england",
        constituency: "Manchester Central",
        constituency_checked: true,
      });
      // Lucy was never asked to sign ControlAI's letter; Jane has no MP.
      await addTestPolitician({ name: "Lucy Powell", constituency: "Manchester Central" });
      await addFollowers([
        { id: "usr-jane", email: "jane@example.com", name: "Jane Smith", phone: "+447700900123" },
        { id: "usr-sam", email: "sam@example.com", name: "Sam Jones", phone: "+447700900124", postcode: "M1 1AE" },
      ]);
      const sent = whatsApp();
      await pulled();
      const id = await text();
      const variant = await addVariant("Ask your MP", {
        body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ask your MP." }] }] },
      });
      await query("UPDATE whatsapp_template_variants SET meta_name = 'ask_' || id WHERE id = $1", [variant]);
      await query(
        `UPDATE whatsapp_templates SET condition = $2, conditional_variant_id = $3
         WHERE id = (SELECT template_id FROM mailings WHERE id = $1)`,
        [id, "controlai-letter:never", variant],
      );
      expect(await startDueBroadcasts()).toEqual([id]);
      const [sam] = await query<{ meets: string[] }>(
        "SELECT merge_values -> 'meets' AS meets FROM broadcast_messages WHERE address = '+447700900124'",
      );
      expect(sam.meets.filter((met) => met.includes("-letter:"))).toEqual(["controlai-letter:never"]);
      expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 2, failed: 0, left: 0 });
      const to = (number: string) => sent.find((one) => one.to === number)!.template;
      expect(to("447700900124").name).toBe(`ask_${variant}`);
      expect(to("447700900123").name).toMatch(/^march_day_\d+$/);
    });

    it("sends those with an MP the version for them, with their MP's name and a link by their copy's own token", async () => {
      await addRow("postcode_places", {
        postcode: "M11AE",
        latitude: 53.4794,
        longitude: -2.2353,
        place: "Manchester",
        region: "england",
        constituency: "Manchester Central",
        constituency_checked: true,
      });
      await addTestPolitician({ name: "Lucy Powell", constituency: "Manchester Central" });
      await addFollowers([
        { id: "usr-jane", email: "jane@example.com", name: "Jane Smith", phone: "+447700900123" },
        { id: "usr-sam", email: "sam@example.com", name: "Sam Jones", phone: "+447700900124", postcode: "M1 1AE" },
      ]);
      const sent = whatsApp();
      await pulled();
      const id = await text();
      const field = (name: string) => ({ type: "field", attrs: { field: name } });
      const variant = await addVariant("Write to your MP", {
        body: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Write to " },
                field(MP_NAME),
                { type: "text", text: " at " },
                field(mpLink("support-sobel-bill")),
                { type: "text", text: " today." },
              ],
            },
          ],
        },
      });
      await query("UPDATE whatsapp_template_variants SET meta_name = 'write_' || id WHERE id = $1", [variant]);
      await query(
        `UPDATE whatsapp_templates SET condition = $2, conditional_variant_id = $3
         WHERE id = (SELECT template_id FROM mailings WHERE id = $1)`,
        [id, HAS_MP, variant],
      );
      expect(await startDueBroadcasts()).toEqual([id]);
      expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 2, failed: 0, left: 0 });
      const to = (number: string) => sent.find((one) => one.to === number)!.template;
      const [{ hash }] = await query<{ hash: string }>(
        "SELECT link_token_hash AS hash FROM broadcast_messages WHERE address = '+447700900124'",
      );
      const body = to("447700900124").components.find((one) => (one as { type: string }).type === "body") as {
        parameters: { parameter_name: string; text: string }[];
      };
      const link = body.parameters.find((one) => one.parameter_name === "mp_link_support_sobel_bill")!.text;
      expect(body.parameters.find((one) => one.parameter_name === "mp_name")?.text).toBe("Lucy Powell");
      const token = /^https:\/\/pauseai\.uk\/write\/([\w-]+)\/support-sobel-bill$/.exec(link)![1];
      // Only the token's hash is kept; Jane, with no MP, gets the text's own, and no token.
      expect(hash).toBe(hashOf(token));
      expect(to("447700900123").name).toMatch(/^march_day_\d+$/);
      expect(
        await query("SELECT link_token_hash IS NULL AS none FROM broadcast_messages WHERE address = '+447700900123'"),
      ).toEqual([{ none: true }]);
    });

    it("sends each version's picture by its address on the site, the text's own and the second version's", async () => {
      await janeAndSam();
      const sent = whatsApp();
      await pulled();
      const id = await text();
      const [mine, theirs] = [await aPicture(), await aPicture()];
      await query(
        `UPDATE whatsapp_template_variants SET header = 'image'
         WHERE id = (SELECT t.default_variant_id FROM whatsapp_templates t JOIN mailings m ON m.template_id = t.id
                     WHERE m.id = $1)`,
        [id],
      );
      // A place kept from before its header was a picture is no part of it.
      await addRow("broadcast_headers", { mailing_id: id, variant: "default", place: PLACE, picture_id: mine });
      await versionOf(id, "approved", theirs);
      expect(await startDueBroadcasts()).toEqual([id]);
      expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 2, failed: 0, left: 0 });
      const header = (number: string) => sent.find((one) => one.to === number)!.template.components[0];
      const shows = (picture: string) => ({
        type: "header",
        parameters: [{ type: "image", image: { link: `https://pauseai.uk/api/text-pictures/${picture}` } }],
      });
      expect(header("447700900123")).toEqual(shows(mine));
      expect(header("447700900124")).toEqual(shows(theirs));
      expect(sent[0].template.components).toHaveLength(2);
    });

    it("waits past its time while the second version's template waits for WhatsApp, though the text's own is approved", async () => {
      await janeAndSam();
      await pulled();
      const id = await text();
      await versionOf(id, "pending");
      expect(await startDueBroadcasts()).toEqual([]);
      expect(await stateOf(id)).toEqual({ state: "scheduled", waiting: true, reason: "approval", gaveUp: false });
    });

    it("sends nothing of one whose second version WhatsApp rejected, though the text's own is approved", async () => {
      await janeAndSam();
      const sent = whatsApp();
      await pulled();
      const id = await text();
      await versionOf(id, "rejected");
      await startDueBroadcasts();
      await sendDueBroadcasts(LATER);
      expect(sent).toEqual([]);
      expect(await stateOf(id)).toMatchObject({ state: "cancelled", gaveUp: true, reason: "template" });
    });

    it("stops one whose second version's words were never sent to WhatsApp when it sends", async () => {
      await janeAndSam();
      const sent = whatsApp();
      await pulled();
      const id = await text();
      await versionOf(id, "draft");
      expect(await startDueBroadcasts()).toEqual([id]);
      expect(await sendDueBroadcasts(LATER)).toMatchObject({ sent: 0 });
      expect(await stateOf(id)).toMatchObject({ state: "cancelled", gaveUp: true, reason: "template" });
      expect(sent).toEqual([]);
    });

    it("stops the texts whose second version has a template WhatsApp stopped, and no others", async () => {
      await janeAndSam();
      await pulled();
      const id = await text();
      const theirs = await versionOf(id);
      const other = await text();
      expect(await stopTextsOn(theirs)).toBe(1);
      expect(await stateOf(id)).toMatchObject({ state: "cancelled", gaveUp: true, reason: "template" });
      expect(await stateOf(other)).toMatchObject({ state: "scheduled", gaveUp: false });
    });
  });
});
