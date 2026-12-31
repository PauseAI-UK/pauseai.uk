import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { query } from "@/lib/server/db.server";
import { docFromMarkup } from "@/lib/letters/format";
import {
  addEmailSends,
  addRow,
  addRows,
  addTestLetter,
  addTestMp,
  connectTestGmail,
  describeWithDatabase,
  importFromLuma,
  useTestDatabase,
} from "@/tests/database";
import { sql } from "@/tests/build";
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
import { receiveWaitingRoomMessage, setCommunityLink } from "@/lib/broadcasts/waiting-room.server";
import { resumeBroadcast } from "@/lib/broadcasts/drafts.server";

beforeEach(() => {
  vi.stubEnv("LUMA_API_KEY", "k");
  vi.stubEnv("CIVICRM_CHAPTER_KEY", "k");
  vi.stubEnv("CIVICRM_ACCESS_CLIENT_ID", "id");
  vi.stubEnv("CIVICRM_ACCESS_CLIENT_SECRET", "secret");
});
afterEach(() => vi.unstubAllEnvs());

/**
 * Jane from the Luma import of the fixture's calendar, where she follows the
 * calendar, registered for its events and hosts the London protest; and as
 * the CiviCRM import would save her, a member.
 */
async function janeFromImports(): Promise<void> {
  await importFromLuma({ alone: false });
  const since = "2026-09-12";
  await addRow("civicrm_contacts", {
    contact_id: 101,
    airtable_id: "recMemberJane",
    email: "jane.fixture@example.com",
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
    newsletter: "subscribed",
    newsletter_since: since,
    volunteer_updates: "subscribed",
    volunteer_updates_since: since,
    joined_date: since,
    intent: "volunteer",
  });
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
  await addRow("letter_events", { letter_id: letterId, details: {} });
  await addEmailSends(
    { purpose: "letter", letter_id: letterId, address: "test-mp@parliament.example", message_id: "m1" },
    { purpose: "forwarded-reply", letter_id: letterId, address: "jane.fixture@example.com", message_id: "m2" },
    { purpose: "forwarded-reply", letter_id: letterId, address: "policy@example.org", message_id: "m3" },
  );
  await addRow("email_problems", { address: "jane.fixture@example.com", reason: "gone", can_reset: true });
  await addRow("opt_outs", {
    address: "jane.fixture@example.com",
    list: "events",
    source: "luma-webhook",
    source_ref: "w",
    unsubscribed_at: sql("now()"),
  });
  // A march sign-up: an entry with no letter, and what Luma said.
  const entry = await addRow("form_entries", {
    form: "march-2026-11",
    name: "Jane",
    email: "jane.fixture@example.com",
    phone: "+447700900000",
    contact_consent: true,
  });
  await addRow("form_entry_luma", { entry_id: entry.id, event_id: "evt-march", status: "added" });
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
    const mailing = await addRow("mailings", {
      title: "Events",
      topic: "events",
      filter: {},
      body: {},
      created_by: "jo@pauseai.uk",
      sent_from: "jo@pauseai.uk",
      from_name: "PauseAI UK",
      due_at: sql("now()"),
      state: "sent",
    });
    await addRow("broadcast_messages", {
      mailing_id: mailing.id,
      supporter_id: id,
      address: "jane.fixture@example.com",
      status: "delivered",
      merge_values: { name: "Jane" },
      sent_at: sql("now()"),
    });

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
    expect(await query("SELECT address, letter_id FROM sends ORDER BY id")).toEqual([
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
      expect(await query("SELECT purpose FROM sends ORDER BY id")).toEqual([
        { purpose: "letter" },
        { purpose: "staff-alert" },
      ]);
      // In the letters inbox, all of it is in Trash: what was sent, and the office's reply.
      expect(lettersMailbox().messages.every((m) => m.labels.has("TRASH"))).toBe(true);
    });

    it("is done all the same when the letters inbox can't be reached, saying so", async () => {
      const id = await janesLetter();
      await query("DELETE FROM gmail_connections");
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
    await addRows(
      "letter_replies",
      {
        letter_id: letter,
        account: "joseph@pauseai.uk",
        gmail_message_id: "on-form",
        gmail_thread_id: "t",
        rfc_message_id: "on-form@mail.gmail.com",
        from_address: "joseph@pauseai.info",
        at: sql("now()"),
        from_us: true,
        blob_key: "joseph@pauseai.uk/on-form.eml.gz",
        size: 1,
      },
      {
        letter_id: letter,
        account: "jane.482913@letters.pauseai.uk",
        gmail_message_id: null,
        gmail_thread_id: null,
        rfc_message_id: "office@parliament.uk",
        at: sql("now()"),
        blob_key: "postmark/on-form.eml.gz",
        size: 1,
      },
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
    const { id: thread } = await addRow("one_off_threads", { latest_at: sql("now()") });
    await addRow("one_off_messages", {
      thread_id: thread,
      account: "policy@pauseai.uk",
      gmail_message_id: "g",
      gmail_thread_id: "t",
      from_address: email,
      addresses: [email],
      at: sql("now()"),
      blob_key: "one-off/x",
      size: 1,
    });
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
    const mailing = { title: "", topic: "newsletter", filter: {}, body: {}, created_by: "jo@pauseai.uk" };
    const sentMailing = await addRow("mailings", mailing);
    const { id: copy } = await addRow("broadcast_messages", {
      mailing_id: sentMailing.id,
      supporter_id: id,
      address: email,
    });
    // Their reply, and our answer to it.
    const reply = await addRow("broadcast_replies", {
      message_id: copy,
      received_at: sql("now()"),
      from_address: email,
      subject: "Re",
      account: "hello@pauseai.uk",
      gmail_message_id: "g-reply",
      gmail_thread_id: "t-reply",
      blob_key: "hello@pauseai.uk/g-reply.eml.gz",
    });
    await addRow("broadcast_answers", {
      reply_id: reply.id,
      draft_id: sql("gen_random_uuid()"),
      body: {},
      sent_at: sql("now()"),
    });
    // A broadcast whose copy to them hasn't gone yet.
    const waitingMailing = await addRow("mailings", mailing);
    await addRow("broadcast_messages", {
      mailing_id: waitingMailing.id,
      supporter_id: id,
      address: email,
      status: "scheduled",
    });
    await addEmailSends(
      { purpose: "broadcast", address: email, message_id: "b-1", broadcast_message_id: copy },
      { purpose: "preferences-link", address: email, message_id: "p-1", broadcast_message_id: null },
      { purpose: "bulk-notice", address: email, message_id: "n-1", broadcast_message_id: null },
      { purpose: "broadcast-answer", address: email, message_id: "a-1", broadcast_message_id: null },
      { purpose: "preferences-link", address: "someone@example.com", message_id: "p-2", broadcast_message_id: null },
    );
    await addRow("preference_links", { token_hash: "h", address: email, expires_at: sql("now()") });
    await addRow("preference_choices", { address: email, topic: "volunteering", wording: "Yes" });
    await addRows(
      "unmatched_mail",
      { account: "policy@pauseai.uk", gmail_message_id: "u-1", sender: email, subject: "About me" },
      { account: "policy@pauseai.uk", gmail_message_id: "u-2", sender: "someone@example.com", subject: "Hi" },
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
    // Their mail to policy@ keeps only its Gmail ID; someone else's is as it was.
    expect(await query("SELECT gmail_message_id AS id, sender, subject FROM unmatched_mail ORDER BY 1")).toEqual([
      { id: "u-1", sender: null, subject: null },
      { id: "u-2", sender: "someone@example.com", subject: "Hi" },
    ]);
    // What we emailed them is gone from the log, but for their copy's send, which stays, as the copy does,
    // without their address; someone else's stays.
    expect(
      await query(
        "SELECT purpose, address FROM sends WHERE purpose IN ('broadcast', 'preferences-link', 'bulk-notice', 'broadcast-answer') ORDER BY id",
      ),
    ).toEqual([
      { purpose: "broadcast", address: null },
      { purpose: "preferences-link", address: "someone@example.com" },
    ]);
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

  it("deletes what's kept under the number of someone linked by their email: their place in the WhatsApp waiting room with its chat, their links and yeses for it, and that it isn't on WhatsApp", async () => {
    vi.stubEnv("WHATSAPP_TOKEN", "token");
    vi.stubEnv("WHATSAPP_ACCOUNT_ID", "fixture-account");
    vi.stubEnv("ANTHROPIC_API_KEY", "key");
    let ours = 0;
    server.use(
      http.post(/graph\.facebook\.com\/.*\/messages$/, () =>
        HttpResponse.json({ messages: [{ id: `wamid.ours-${++ours}` }] }),
      ),
    );
    const number = "+447700900123";
    await setCommunityLink("https://chat.whatsapp.com/TestInvite", "jo@pauseai.uk");
    // She asks to join, and her reply gives an email, so the entry she's let in as is linked by it, not her number.
    const message = { number, profileName: "Jane", at: new Date() };
    await receiveWaitingRoomMessage({
      ...message,
      messageId: "wamid.in-1",
      kept: { kind: null, body: "Hi PauseAI UK, I'd like to join (parents)" },
    });
    await receiveWaitingRoomMessage({
      ...message,
      messageId: "wamid.in-2",
      kept: { kind: null, body: "I'm a parent worried about AI and my kids, LS6 1AA jane.smith@example.com" },
    });
    const [link] = await query<{ id: number; by: string; value: string }>(
      "SELECT supporter_id::int AS id, matched_by AS by, matched_value AS value FROM supporter_links",
    );
    expect(link).toMatchObject({ by: "email", value: "jane.smith@example.com" });
    expect(await query("SELECT state FROM waiting_room WHERE number = $1", [number])).toEqual([{ state: "let-in" }]);
    await addRow("preference_links", { token_hash: "h", address: number, expires_at: sql("now()") });
    await addRow("preference_choices", { address: number, way: "text", topic: "events", wording: "Yes" });
    await addRow("whatsapp_unreachable", { number });
    await eraseSupporter(link.id, "ICO-11", "jo@pauseai.uk");
    expect({
      waitingRoom: await query("SELECT number FROM waiting_room"),
      chat: await query("SELECT count(*)::int AS messages FROM waiting_room_messages"),
      links: await query("SELECT address FROM preference_links"),
      yeses: await query("SELECT address FROM preference_choices"),
      unreachable: await query("SELECT number FROM whatsapp_unreachable"),
    }).toEqual({ waitingRoom: [], chat: [{ messages: 0 }], links: [], yeses: [], unreachable: [] });
  });

  it("deletes their replies to a broadcast, and our answers, on a copy that a merge with their other supporter took from them", async () => {
    stubLettersInboxEnv();
    // Two supporters, by two addresses, were each sent the broadcast, and she replied from the second.
    await addRows(
      "form_entries",
      { form: "march-2026-11", name: "Jane Smith", email: "jane.smith@example.com", contact_consent: true },
      { form: "march-2026-11", name: "Jane Smith", email: "jane@work.example", contact_consent: true },
    );
    await linkSupporters();
    const [first, second] = await query<{ id: number }>("SELECT id::int AS id FROM supporters ORDER BY id");
    const broadcast = await addRow("mailings", {
      title: "",
      topic: "newsletter",
      filter: {},
      body: {},
      created_by: "jo@pauseai.uk",
    });
    await addRow("broadcast_messages", {
      mailing_id: broadcast.id,
      supporter_id: first.id,
      address: "jane.smith@example.com",
    });
    const copy = await addRow("broadcast_messages", {
      mailing_id: broadcast.id,
      supporter_id: second.id,
      address: "jane@work.example",
    });
    await saveLetterReply("hello@pauseai.uk/g-merged.eml.gz", Buffer.from("x"));
    const reply = await addRow("broadcast_replies", {
      message_id: copy.id,
      received_at: sql("now()"),
      from_address: "jane@work.example",
      subject: "Re: News",
      account: "hello@pauseai.uk",
      gmail_message_id: "g-merged",
      gmail_thread_id: "t-merged",
      blob_key: "hello@pauseai.uk/g-merged.eml.gz",
    });
    await addRow("broadcast_answers", {
      reply_id: reply.id,
      draft_id: sql("gen_random_uuid()"),
      body: {},
      sent_at: sql("now()"),
    });
    // She gives both addresses the same number, so the two are one: the newer's copy of the broadcast loses its
    // supporter, as the older has one (merge_supporters_by_phone()).
    await addRows(
      "form_entries",
      { form: "march-freeze", name: "Jane", email: "jane.smith@example.com", phone: "+447700900123" },
      { form: "march-freeze", name: "Jane", email: "jane@work.example", phone: "+447700900123" },
    );
    await linkSupporters();
    expect(await query("SELECT id::int AS id FROM supporters")).toEqual([first]);
    expect(await query("SELECT supporter_id, address FROM broadcast_messages WHERE id = $1", [copy.id])).toEqual([
      { supporter_id: null, address: null },
    ]);
    await eraseSupporter(first.id, "ICO-12", "jo@pauseai.uk");
    expect({
      replies: await query("SELECT from_address, subject FROM broadcast_replies"),
      answers: await query("SELECT count(*)::int AS answers FROM broadcast_answers"),
      message: (await letterReply("hello@pauseai.uk/g-merged.eml.gz")) !== undefined,
    }).toEqual({ replies: [], answers: [{ answers: 0 }], message: false });
  });

  it("deletes what we emailed someone whose only records are form entries from the log of sends", async () => {
    const mp = await addTestMp();
    const letter = await addTestLetter({
      politicianId: mp,
      senderName: "Jane Smith",
      senderEmail: "jane.smith@example.com",
    });
    await linkSupporters();
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM supporters");
    await addEmailSends(
      { purpose: "letter", letter_id: letter, address: "test-mp@parliament.example", message_id: "m-1" },
      { purpose: "forwarded-reply", letter_id: letter, address: "jane.smith@example.com", message_id: "m-2" },
      { purpose: "preferences-link", address: "jane.smith@example.com", message_id: "m-3" },
      { purpose: "bulk-notice", address: "jane.smith@example.com", message_id: "m-4" },
      { purpose: "preferences-link", address: "someone@example.com", message_id: "m-5" },
    );
    await eraseSupporter(id, "ICO-13", "jo@pauseai.uk");
    // Her letter's send stays, as a record it went to that MP, and someone else's link.
    expect(await query("SELECT purpose, address FROM sends ORDER BY id")).toEqual([
      { purpose: "letter", address: "test-mp@parliament.example" },
      { purpose: "preferences-link", address: "someone@example.com" },
    ]);
  });

  /** Jane, from a march sign-up alone, with an email, a number and a postcode; her supporter ID. */
  async function janeFromTheMarch(): Promise<number> {
    await addRow("form_entries", {
      form: "march-2026-11",
      name: "Jane Smith",
      email: "jane.smith@example.com",
      phone: "+447700900123",
      postcode: "ZZ99 9ZZ",
      contact_consent: true,
    });
    await linkSupporters();
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM supporters");
    return id;
  }

  it("takes a provider's words out of what became of each copy they were sent, keeping what happened and when", async () => {
    const id = await janeFromTheMarch();
    const other = await addRow("supporters", {});
    const broadcast = await addRow("mailings", {
      title: "",
      topic: "newsletter",
      filter: {},
      body: {},
      created_by: "jo@pauseai.uk",
    });
    const [hers, theirs] = await addRows(
      "broadcast_messages",
      { mailing_id: broadcast.id, supporter_id: id, address: "jane.smith@example.com" },
      { mailing_id: broadcast.id, supporter_id: other.id, address: "someone@example.com" },
    );
    const quoting = { reason: "550 5.1.1 <someone@example.com>: Recipient address rejected" };
    const [herSend, theirSend] = await addEmailSends(
      {
        at: "2026-11-02T10:00:00Z",
        purpose: "broadcast",
        address: hers.address,
        message_id: "b-hers",
        broadcast_message_id: hers.id,
      },
      {
        at: "2026-11-02T10:00:00Z",
        purpose: "broadcast",
        address: theirs.address,
        message_id: "b-theirs",
        broadcast_message_id: theirs.id,
      },
    );
    await addRows(
      "send_events",
      // A bounce read from Gmail quotes the address it couldn't reach.
      {
        send_id: herSend.id,
        kind: "bounced",
        at: "2026-11-02T10:01:00Z",
        details: { reason: "550 5.1.1 <jane.smith@example.com>: Recipient address rejected" },
      },
      // WhatsApp's failure, by its code and its words; and a send that never finished, which is only a flag.
      {
        send_id: herSend.id,
        kind: "failed",
        at: "2026-11-02T10:02:00Z",
        details: { code: 131026, title: "Message undeliverable to +447700900123" },
      },
      { send_id: herSend.id, kind: "failed", at: "2026-11-02T10:03:00Z", details: { unfinished: true } },
      { send_id: theirSend.id, kind: "bounced", at: "2026-11-02T10:04:00Z", details: quoting },
    );
    // A complaint, which quotes her address too.
    await addRow("broadcast_message_events", {
      message_id: hers.id,
      kind: "opted-out",
      at: "2026-11-02T10:05:00Z",
      details: { reason: "Complaint from jane.smith@example.com" },
    });
    await eraseSupporter(id, "ICO-14", "jo@pauseai.uk");
    expect(
      await query(
        `SELECT kind, to_char(at AT TIME ZONE 'UTC', 'HH24:MI') AS at, details FROM send_events
         UNION ALL SELECT kind, to_char(at AT TIME ZONE 'UTC', 'HH24:MI'), details FROM broadcast_message_events
         ORDER BY at`,
      ),
    ).toEqual([
      { kind: "bounced", at: "10:01", details: {} },
      { kind: "failed", at: "10:02", details: { code: 131026 } },
      { kind: "failed", at: "10:03", details: { unfinished: true } },
      // Someone else's is as it was.
      { kind: "bounced", at: "10:04", details: quoting },
      { kind: "opted-out", at: "10:05", details: {} },
    ]);
    // Her copy's send stays, as what became of it does, without her address; someone else's is as it was.
    expect(await query("SELECT address FROM sends ORDER BY id")).toEqual([
      { address: null },
      { address: "someone@example.com" },
    ]);
  });

  it("takes their details out of the search of each broadcast that will take no more copies, leaving one that can still send", async () => {
    const id = await janeFromTheMarch();
    const search = { q: "Jane.Smith@example.com", near: "zz99 9zz", within: "10", contact: "email:newsletter:yes" };
    const filter = { list: "supporters", params: search };
    const past = "2026-01-01T00:00:00Z";
    const broadcast = {
      title: "",
      topic: "newsletter",
      filter,
      body: {},
      created_by: "jo@pauseai.uk",
      sent_from: "hello@pauseai.uk",
      from_name: "PauseAI UK",
      due_at: past,
    };
    // One the site stopped, as it hadn't all gone in time, which staff can set going again.
    const stoppedItself = { state: "cancelled", gave_up: true, wait_reason: "late", waiting_since: past };
    const rolling = { after_days: 1, after_what: "first-seen" };
    const [draft, scheduled, sending, sent, stoppedByStaff, resumable, rollingEnded, rollingOn, someoneElses] =
      await addRows(
        "mailings",
        { ...broadcast, state: "draft" },
        { ...broadcast, state: "scheduled" },
        { ...broadcast, state: "sending" },
        { ...broadcast, state: "sent" },
        { ...broadcast, state: "cancelled" },
        { ...broadcast, ...stoppedItself },
        // A rolling one that stopped itself, whose end has passed, and one whose end is still to come.
        { ...broadcast, ...stoppedItself, ...rolling, ends_at: past },
        { ...broadcast, ...stoppedItself, ...rolling, ends_at: "2099-01-01T00:00:00Z" },
        { ...broadcast, state: "sent", filter: { list: "supporters", params: { q: "Sam", contact: search.contact } } },
      );
    await eraseSupporter(id, "ICO-15", "jo@pauseai.uk");
    const searched = async () =>
      (
        await query<{ id: number }>("SELECT id::int AS id FROM mailings WHERE filter = $1::jsonb ORDER BY id", [
          JSON.stringify(filter),
        ])
      ).map((row) => row.id);
    // Those that can still send keep their search, which taking out would send them to everyone else.
    expect(await searched()).toEqual([draft.id, scheduled.id, sending.id, resumable.id, rollingOn.id]);
    // The rest keep only what names no one, the list and their other filters.
    expect(
      await query("SELECT DISTINCT filter FROM mailings WHERE id = ANY($1::bigint[])", [
        [sent.id, stoppedByStaff.id, rollingEnded.id],
      ]),
    ).toEqual([{ filter: { list: "supporters", params: { contact: search.contact } } }]);
    expect(await query("SELECT filter FROM mailings WHERE id = $1", [someoneElses.id])).toEqual([
      { filter: { list: "supporters", params: { q: "Sam", contact: search.contact } } },
    ]);
    // None of those it took the search out of can be set going again; those it left can.
    for (const finished of [sent, stoppedByStaff, rollingEnded]) {
      expect(await resumeBroadcast(finished.id, "jo@pauseai.uk")).toBe(false);
    }
    expect(await resumeBroadcast(resumable.id, "jo@pauseai.uk")).toBe(true);
    expect(await resumeBroadcast(rollingOn.id, "jo@pauseai.uk")).toBe(true);
  });

  it("takes their details out of saved filters, while it can still find them", async () => {
    const mp = await addTestMp();
    const id = await janeWithEverything(mp);
    const filter = await addRow("saved_filters", {
      list: "supporters",
      name: "Supporters: Search jane.fixture@example.com",
      params: { q: "jane.fixture@example.com" },
      created_by: "sam@pauseai.uk",
    });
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
    await addEmailSends({
      purpose: "letter",
      letter_id: letter,
      address: "mp@parliament.uk",
      message_id: "kept-1",
      subject: "Her own subject",
      from_address: "jane.smith@letters.example",
    });
    await eraseSupporter(id, "ICO-2", "jo@pauseai.uk");
    expect(
      await query(
        "SELECT s.letter_id, x.subject, s.from_address, s.address FROM sends s JOIN email_sends x ON x.send_id = s.id WHERE s.message_id = 'kept-1'",
      ),
    ).toEqual([{ letter_id: null, subject: null, from_address: null, address: "mp@parliament.uk" }]);
  });
});
