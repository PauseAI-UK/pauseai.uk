import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { query } from "@/lib/server/db.server";
import { docFromMarkup } from "@/lib/letters/format";
import { addTestLetter, addTestMp, connectTestGmail, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { deliverToLettersInbox, lettersMailbox, resetLettersInbox } from "@/lib/server/fixtures/letters-inbox";
import { LETTERS_INBOX, stubLettersInboxEnv, testMail, testProxy } from "@/tests/gmail-sends";
import { readGmail } from "@/lib/jobs/gmail-reading.server";
import { submitLetter } from "../../app/api/email-your-mp/letters/mp-letters.server";
import { letterReply, saveLetterReply } from "@/lib/server/outside-services/blobs.server";
import { eraseSupporter } from "./erase.server";
import { recordOptOut } from "@/lib/supporters/opt-outs.server";
import { importLuma } from "@/lib/events/luma-import.server";
import { importCivicrm } from "@/lib/jobs/civicrm-import.server";
import { linkSupporters } from "@/lib/supporters/records.server";
import { erasureProblems } from "./copy";
import { addAdmin } from "@/tests/notifications";

beforeEach(() => {
  vi.stubEnv("LUMA_API_KEY", "k");
  vi.stubEnv("CIVICRM_CHAPTER_KEY", "k");
  vi.stubEnv("CIVICRM_ACCESS_CLIENT_ID", "id");
  vi.stubEnv("CIVICRM_ACCESS_CLIENT_SECRET", "secret");
});
afterEach(() => vi.unstubAllEnvs());

/** Jane as the Luma and CiviCRM imports would save her: a Luma user who registered for and hosts an event, and a member in CiviCRM. */
async function janeFromImports(): Promise<void> {
  await query(
    `INSERT INTO luma_events (id, name, url, start_at, access)
       VALUES ('evt-fixture-london-protest', 'London protest', 'https://luma.com/london', '2026-10-10T12:00:00Z', 'manage');
     INSERT INTO luma_people (user_id, email, name, contact_since)
       VALUES ('usr-fixture-1', 'jane.fixture@example.com', 'Jane Fixture', '2026-09-20T09:00:00Z');
     INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at, phone, postcode, utm_source)
       VALUES ('gst-1', 'evt-fixture-london-protest', 'usr-fixture-1', 'approved', '2026-09-26T12:00:00Z', '+447700900001', 'M1 1AE', 'brixton');
     INSERT INTO luma_event_hosts (event_id, user_id) VALUES ('evt-fixture-london-protest', 'usr-fixture-1');
     INSERT INTO civicrm_contacts (contact_id, airtable_id, email, on_hold, on_hold_since, no_bulk_email, no_bulk_email_since,
         do_not_email, do_not_email_since, do_not_phone, do_not_phone_since, do_not_sms, do_not_sms_since,
         newsletter, newsletter_since, volunteer_updates, volunteer_updates_since, joined_date, intent)
       VALUES (101, 'recMemberJane', 'jane.fixture@example.com', false, '2026-09-12', false, '2026-09-12', false, '2026-09-12',
         false, '2026-09-12', false, '2026-09-12', 'subscribed', '2026-09-12', 'subscribed', '2026-09-12', '2026-09-12', 'volunteer')`,
  );
}

async function janeWithEverything(mp: number): Promise<number> {
  // Jane: a Luma user with registrations, a member in CiviCRM, a letter with a reply forwarded to her, a bounce record, and an opt-out.
  await janeFromImports();
  const letterId = await addTestLetter({
    politicianId: mp,
    senderName: "Jane",
    senderEmail: "jane.fixture@example.com",
    contactConsent: true,
    postmarkMailbox: "h1",
  });
  await query("INSERT INTO letter_events (letter_id, status, details) VALUES ($1, 'sent', '{}')", [letterId]);
  await query(
    `INSERT INTO email_sends (purpose, letter_id, address, outcome, message_id) VALUES
       ('letter', $1, 'test-mp@parliament.example', 'sent', 'm1'),
       ('forwarded-reply', $1, 'jane.fixture@example.com', 'sent', 'm2'),
       ('forwarded-reply', $1, 'policy@example.org', 'sent', 'm3')`,
    [letterId],
  );
  await query(
    `INSERT INTO email_problems (address, kind, reason, can_reset) VALUES ('jane.fixture@example.com', 'hard', 'gone', true)`,
  );
  await query(
    `INSERT INTO opt_outs (address, list, source, source_ref, unsubscribed_at) VALUES ('jane.fixture@example.com', 'events', 'luma-webhook', 'w', now())`,
  );
  // A march sign-up: an entry with no letter, and what Luma said.
  await query(
    `WITH entry AS (
       INSERT INTO form_entries (form, name, email, phone, contact_consent)
       VALUES ('march-2026-11', 'Jane', 'jane.fixture@example.com', '+447700900000', true) RETURNING id)
     INSERT INTO form_entry_luma (entry_id, event_id, status) SELECT id, 'evt-march', 'added' FROM entry`,
  );
  await linkSupporters();
  const [{ id }] = await query<{ id: number }>(
    `SELECT k.supporter_id::int AS id FROM supporter_links k JOIN letters_from_supporters s ON s.entry_id = k.form_entry_id
     WHERE s.id = $1`,
    [letterId],
  );
  return id;
}

describeWithDatabase("eraseSupporter", () => {
  useTestDatabase();

  it("deletes what each source holds, keeps what stops us mailing the address and the IDs that keep her out, and logs it", async () => {
    const mp = await addTestMp();
    const id = await janeWithEverything(mp);
    // She hosts the London protest.
    expect(await query("SELECT event_id FROM luma_event_hosts WHERE user_id = 'usr-fixture-1'")).toEqual([
      { event_id: "evt-fixture-london-protest" },
    ]);
    // A mailing that went to her.
    await query(
      `WITH m AS (
         INSERT INTO mailings (title, audience, channel, topic, filter, body, created_by, sent_from, from_name, due_at, state)
         VALUES ('Events', 'supporters', 'email', 'events', '{}', '{}', 'jo@pauseai.uk', 'jo@pauseai.uk', 'PauseAI UK', now(), 'sent')
         RETURNING id)
       INSERT INTO broadcast_messages (mailing_id, supporter_id, address, status, merge_values, sent_at)
       SELECT id, $1, 'jane.fixture@example.com', 'delivered', '{"name": "Jane"}', now() FROM m`,
      [id],
    );

    expect(await eraseSupporter(id, "ICO-123", "jo@pauseai.uk")).toEqual({
      lumaUsers: 1,
      formEntries: 2,
      letters: 1,
      members: 1,
      proxies: 0,
      messages: 0,
      oneOffs: 0,
      notCleared: [],
    });
    expect(await query("SELECT 1 FROM supporters WHERE id = $1", [id])).toEqual([]);
    expect(await query("SELECT 1 FROM luma_people WHERE user_id = 'usr-fixture-1'")).toEqual([]);
    expect(await query("SELECT 1 FROM luma_guests WHERE user_id = 'usr-fixture-1'")).toEqual([]);
    // Her event has one host fewer.
    expect(await query("SELECT 1 FROM luma_event_hosts WHERE user_id = 'usr-fixture-1'")).toEqual([]);
    expect(await query("SELECT 1 FROM form_entries WHERE email = 'jane.fixture@example.com'")).toEqual([]);
    expect(await query("SELECT 1 FROM letters_from_supporters")).toEqual([]);
    expect(await query("SELECT 1 FROM form_entry_luma")).toEqual([]);
    expect(await query("SELECT count(*)::int AS n FROM letter_events")).toEqual([{ n: 0 }]);
    // The letter's own send and the copy to the shared inbox stay, without their letter; the one to Jane goes.
    expect(await query("SELECT address, letter_id FROM email_sends ORDER BY id")).toEqual([
      { address: "test-mp@parliament.example", letter_id: null },
      { address: "policy@example.org", letter_id: null },
    ]);
    expect(
      await query("SELECT count(*)::int AS n FROM email_problems WHERE address = 'jane.fixture@example.com'"),
    ).toEqual([{ n: 1 }]);
    expect(await query("SELECT count(*)::int AS n FROM opt_outs WHERE address = 'jane.fixture@example.com'")).toEqual([
      { n: 1 },
    ]);
    expect(await query("SELECT user_id FROM luma_erased")).toEqual([{ user_id: "usr-fixture-1" }]);
    expect(await query("SELECT 1 FROM civicrm_contacts WHERE email = 'jane.fixture@example.com'")).toEqual([]);
    expect(await query("SELECT contact_id::int AS id FROM civicrm_erased")).toEqual([{ id: 101 }]);
    // The message stays, as one delivered, without who to or what it said.
    expect(await query("SELECT supporter_id, address, merge_values, status FROM broadcast_messages")).toEqual([
      { supporter_id: null, address: null, merge_values: null, status: "delivered" },
    ]);
    expect(await query("SELECT actor, action, details FROM audit_log ORDER BY id DESC LIMIT 1")).toEqual([
      {
        actor: "jo@pauseai.uk",
        action: "erase supporter",
        details: {
          id,
          reference: "ICO-123",
          lumaUsers: 1,
          formEntries: 2,
          letters: 1,
          members: 1,
          proxies: 0,
          messages: 0,
          oneOffs: 0,
        },
      },
    ]);
  });

  it("keeps the next Luma and CiviCRM imports from bringing her back, leaving everyone else", async () => {
    await janeFromImports();
    await linkSupporters();
    const [{ id }] = await query<{ id: number }>(
      "SELECT supporter_id::int AS id FROM supporter_links WHERE luma_user_id = 'usr-fixture-1'",
    );
    await eraseSupporter(id, "ICO-123", "jo@pauseai.uk");
    await importLuma("test");
    await importCivicrm("test");
    expect(await query("SELECT 1 FROM luma_people WHERE user_id = 'usr-fixture-1'")).toEqual([]);
    expect(await query("SELECT 1 FROM luma_event_hosts WHERE user_id = 'usr-fixture-1'")).toEqual([]);
    expect(await query("SELECT 1 FROM civicrm_contacts WHERE contact_id = 101")).toEqual([]);
    expect(await query("SELECT count(*)::int AS n FROM supporters")).toEqual([{ n: 16 }]);
  });

  describe("a letter from the letters inbox", () => {
    beforeEach(async () => {
      stubLettersInboxEnv();
      resetLettersInbox();
      vi.spyOn(console, "error").mockImplementation(() => {});
      await addTestMp();
      await connectTestGmail(LETTERS_INBOX);
      // On All for letters, so the MP's reply to check is emailed to them.
      await addAdmin();
    });
    afterEach(() => vi.restoreAllMocks());

    /** Jane's letter, and the office's reply to her proxy, kept and relayed. Returns her supporter ID. */
    async function janesLetter(): Promise<number> {
      await submitLetter({
        campaign: "regulate-letter-pm",
        name: "Jane Smith",
        postcode: "zz9 9zz",
        address: "1 High Street",
        email: "jane@example.com",
        subject: "Please back a pause",
        letter: docFromMarkup("Dear Mr McTestface,\n\nPlease back a pause."),
        draftHash: "",
        consent: false,
        nickname: "",
        turnstileToken: "",
      });
      deliverToLettersInbox(testMail({ from: "test-mp@parliament.example", to: testProxy("jane.smith") }));
      await readGmail("test");
      return (await query<{ id: number }>("SELECT supporter_id::int AS id FROM supporter_links"))[0].id;
    }

    it("deletes her proxy, her draft and every message kept, their blobs too, and moves the mail to Trash", async () => {
      const id = await janesLetter();
      const [{ key }] = await query<{ key: string }>("SELECT blob_key AS key FROM letter_replies");
      expect(await eraseSupporter(id, "ICO-124", "jo@pauseai.uk")).toMatchObject({
        letters: 1,
        proxies: 1,
        oneOffs: 0,
        messages: 4,
      });
      expect(await query("SELECT tag FROM proxies")).toEqual([{ tag: "testy.mctestface.mp" }]);
      expect(await query("SELECT 1 FROM letter_replies")).toEqual([]);
      expect(await query("SELECT 1 FROM letter_relays")).toEqual([]);
      expect(await letterReply(key)).toBeUndefined();
      // Only the letter's own send stays, without its letter, and the notification of the MP's reply to check,
      // which names no one; the copy, the relay and the rest go.
      expect(await query("SELECT purpose FROM email_sends ORDER BY id")).toEqual([
        { purpose: "letter" },
        { purpose: "staff-alert" },
      ]);
      // In the letters inbox, all of it is in Trash: what was sent, and the office's reply.
      expect(lettersMailbox().messages.every((m) => m.labels.has("TRASH"))).toBe(true);
    });

    it("is done all the same when the letters inbox can't be reached, saying so", async () => {
      const id = await janesLetter();
      await query("UPDATE staff_accounts SET gmail_token = NULL, gmail_connected_at = NULL, gmail_history_id = NULL");
      expect(await eraseSupporter(id, "ICO-125", "jo@pauseai.uk")).toMatchObject({
        proxies: 1,
        notCleared: ["mail"],
      });
      expect(console.error).toHaveBeenCalledWith(erasureProblems.notCleared({ what: "mail" }).what, expect.any(String));
    });
  });

  it("deletes the stored mail of a reply on a form letter, leaving the mailbox's alone, and doesn't keep it again", async () => {
    stubLettersInboxEnv();
    const mp = await addTestMp();
    const id = await janeWithEverything(mp);
    const [{ letter }] = await query<{ letter: number }>(
      `SELECT s.id::int AS letter FROM letters_from_supporters s JOIN supporter_links k ON k.form_entry_id = s.entry_id WHERE k.supporter_id = $1 LIMIT 1`,
      [id],
    );
    await saveLetterReply("joseph@pauseai.uk/on-form.eml.gz", Buffer.from("x"));
    await saveLetterReply("postmark/on-form.eml.gz", Buffer.from("x"));
    await query(
      `INSERT INTO letter_replies (letter_id, account, gmail_message_id, gmail_thread_id, rfc_message_id, from_address, at, from_us, blob_key, size)
       VALUES ($1, 'joseph@pauseai.uk', 'on-form', 't', 'on-form@mail.gmail.com', 'joseph@pauseai.info', now(), true, 'joseph@pauseai.uk/on-form.eml.gz', 1),
              ($1, 'jane.482913@letters.pauseai.uk', NULL, NULL, 'office@parliament.uk', 'mp@parliament.uk', now(), false, 'postmark/on-form.eml.gz', 1)`,
      [letter],
    );
    await eraseSupporter(id, "ICO-10", "jo@pauseai.uk");
    expect(await letterReply("joseph@pauseai.uk/on-form.eml.gz")).toBeUndefined();
    // Kept from Postmark, it has no Gmail ID, so there's no reading of it to stop.
    expect(await letterReply("postmark/on-form.eml.gz")).toBeUndefined();
    vi.unstubAllEnvs();
    expect(await query("SELECT account FROM one_off_erased")).toEqual([{ account: "joseph@pauseai.uk" }]);
  });

  it("is done all the same when a one-off email's blob can't be deleted, saying so", async () => {
    stubLettersInboxEnv();
    const mp = await addTestMp();
    const id = await janeWithEverything(mp);
    const [{ email }] = await query<{ email: string }>(
      "SELECT matched_value AS email FROM supporter_links WHERE supporter_id = $1 LIMIT 1",
      [id],
    );
    const [{ thread }] = await query<{ thread: number }>(
      "INSERT INTO one_off_threads (latest_at) VALUES (now()) RETURNING id::int AS thread",
    );
    await query(
      `INSERT INTO one_off_messages (thread_id, account, gmail_message_id, gmail_thread_id, from_address, addresses, at, from_us, blob_key, size)
       VALUES ($1, 'policy@pauseai.uk', 'g', 't', $2, ARRAY[$2], now(), false, 'one-off/x', 1)`,
      [thread, email],
    );
    server.use(http.delete("https://blobs.fixture.invalid/*", () => new HttpResponse(null, { status: 500 })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await eraseSupporter(id, "ICO-9", "jo@pauseai.uk")).toMatchObject({
      oneOffs: 1,
      notCleared: ["oneOffs"],
    });
    expect(console.error).toHaveBeenCalledWith(
      erasureProblems.notCleared({ what: "oneOffs" }).what,
      expect.any(String),
    );
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    expect(await query("SELECT 1 FROM one_off_threads")).toEqual([]);
  });

  it("deletes their replies to broadcasts, their contact preferences links and yeses, and what CiviCRM has answered for them", async () => {
    stubLettersInboxEnv();
    const mp = await addTestMp();
    const id = await janeWithEverything(mp);
    const [{ email }] = await query<{ email: string }>(
      "SELECT lower(matched_value) AS email FROM supporter_links WHERE supporter_id = $1 AND matched_by = 'email' LIMIT 1",
      [id],
    );
    const [{ copy }] = await query<{ copy: number }>(
      `WITH m AS (
         INSERT INTO mailings (title, audience, channel, topic, filter, body, created_by, state)
         VALUES ('', 'supporters', 'email', 'newsletter', '{}', '{}', 'jo@pauseai.uk', 'draft') RETURNING id)
       INSERT INTO broadcast_messages (mailing_id, supporter_id, address, status) SELECT id, $1, $2, 'sent' FROM m
       RETURNING id::int AS copy`,
      [id, email],
    );
    // Their reply, and our answer to it.
    await query(
      `WITH r AS (
         INSERT INTO broadcast_replies (message_id, received_at, from_address, subject, account, gmail_message_id,
           gmail_thread_id, blob_key, automatic)
         VALUES ($1, now(), $2, 'Re', 'hello@pauseai.uk', 'g-reply', 't-reply', 'hello@pauseai.uk/g-reply.eml.gz', false)
         RETURNING id)
       INSERT INTO broadcast_answers (reply_id, draft_id, sent_by, body, status, sent_at)
       SELECT id, gen_random_uuid(), 'jo@pauseai.uk', '{}', 'sent', now() FROM r`,
      [copy, email],
    );
    // A broadcast whose copy to them hasn't gone yet.
    await query(
      `WITH m AS (
         INSERT INTO mailings (title, audience, channel, topic, filter, body, created_by, state)
         VALUES ('', 'supporters', 'email', 'newsletter', '{}', '{}', 'jo@pauseai.uk', 'draft') RETURNING id)
       INSERT INTO broadcast_messages (mailing_id, supporter_id, address, status) SELECT id, $1, $2, 'scheduled' FROM m`,
      [id, email],
    );
    await query(
      `INSERT INTO email_sends (purpose, address, outcome, message_id, broadcast_message_id) VALUES
         ('broadcast', $1, 'sent', 'b-1', $2), ('preferences-link', $1, 'sent', 'p-1', NULL),
         ('bulk-notice', $1, 'sent', 'n-1', NULL), ('broadcast-answer', $1, 'sent', 'a-1', NULL),
         ('preferences-link', 'someone@example.com', 'sent', 'p-2', NULL)`,
      [email, copy],
    );
    await query("INSERT INTO preference_links (token_hash, address, expires_at) VALUES ('h', $1, now())", [email]);
    await query(
      "INSERT INTO preference_choices (address, way, topic, wording) VALUES ($1, 'email', 'volunteering', 'Yes')",
      [email],
    );
    await recordOptOut({
      address: email,
      list: "newsletter",
      source: "link",
      sourceRef: "a",
      unsubscribedAt: new Date(),
    });
    await recordOptOut({ address: email, list: "bulk", source: "link", sourceRef: "b", unsubscribedAt: new Date() });
    await query("UPDATE civicrm_updates SET status = 'accepted', answered_at = now() WHERE change = 'unsubscribe'");
    server.use(http.delete("https://blobs.fixture.invalid/*", () => new HttpResponse(null, { status: 500 })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await eraseSupporter(id, "ICO-10", "jo@pauseai.uk")).toMatchObject({ notCleared: ["replies"] });
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    expect(await query("SELECT 1 FROM broadcast_replies")).toEqual([]);
    expect(await query("SELECT 1 FROM broadcast_answers")).toEqual([]);
    expect(await query("SELECT 1 FROM preference_links")).toEqual([]);
    expect(await query("SELECT 1 FROM preference_choices")).toEqual([]);
    // What we emailed them is gone from the log; someone else's stays.
    expect(
      await query(
        "SELECT address FROM email_sends WHERE purpose IN ('broadcast', 'preferences-link', 'bulk-notice', 'broadcast-answer')",
      ),
    ).toEqual([{ address: "someone@example.com" }]);
    // The copy still to go won't, so the broadcast can finish.
    expect(await query("SELECT status, skip_reason FROM broadcast_messages ORDER BY id")).toEqual([
      { status: "sent", skip_reason: null },
      { status: "skipped", skip_reason: "no-permission" },
    ]);
    // The opt-outs stay, and the one still to go to CiviCRM.
    expect(await query("SELECT change FROM civicrm_updates")).toEqual([{ change: "no_bulk_email" }]);
    expect(await query("SELECT list FROM opt_outs WHERE source = 'link' ORDER BY id")).toEqual([
      { list: "newsletter" },
      { list: "bulk" },
    ]);
  });

  it("takes their details out of saved filters, while it can still find them", async () => {
    const mp = await addTestMp();
    const id = await janeWithEverything(mp);
    const [filter] = await query<{ id: number }>(
      `INSERT INTO saved_filters (list, name, params, created_by)
       VALUES ('supporters', 'Supporters: Search jane.fixture@example.com', '{"q": "jane.fixture@example.com"}', 'sam@pauseai.uk')
       RETURNING id::int AS id`,
    );
    await eraseSupporter(id, "ICO-1", "jo@pauseai.uk");
    const [after] = await query("SELECT name, params FROM saved_filters WHERE id = $1", [filter.id]);
    expect(after).toEqual({ name: "Supporters: Search", params: {} });
  });

  it("does nothing for a supporter that doesn't exist", async () => {
    expect(await eraseSupporter(999, "ref", "jo@pauseai.uk")).toBeUndefined();
    expect(await query("SELECT count(*)::int AS n FROM audit_log")).toEqual([{ n: 0 }]);
  });

  it("keeps a letter's row in the send log, without who could be named by it, and the one-off emails with their address go", async () => {
    const mp = await addTestMp();
    const id = await janeWithEverything(mp);
    const [{ letter }] = await query<{ letter: number }>(
      `SELECT s.id::int AS letter FROM letters_from_supporters s JOIN supporter_links k ON k.form_entry_id = s.entry_id
       WHERE k.supporter_id = $1 LIMIT 1`,
      [id],
    );
    await query(
      `INSERT INTO email_sends (purpose, letter_id, address, outcome, message_id, subject, from_address)
       VALUES ('letter', $1, 'mp@parliament.uk', 'sent', 'kept-1', 'Her own subject', 'jane.smith@letters.example')`,
      [letter],
    );
    await eraseSupporter(id, "ICO-2", "jo@pauseai.uk");
    expect(
      await query("SELECT letter_id, subject, from_address, address FROM email_sends WHERE message_id = 'kept-1'"),
    ).toEqual([{ letter_id: null, subject: null, from_address: null, address: "mp@parliament.uk" }]);
  });
});
