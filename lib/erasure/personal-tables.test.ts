import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { query } from "@/lib/server/db.server";
import { docFromMarkup } from "@/lib/letters/format";
import {
  addAuditEntry,
  addEmailSends,
  addRow,
  addRows,
  addTestMp,
  connectTestGmail,
  describeWithDatabase,
  importFromLuma,
  useTestDatabase,
} from "@/tests/database";
import { sql, type Table } from "@/tests/build";
import { deliverToLettersInbox, resetLettersInbox } from "@/lib/server/fixtures/letters-inbox";
import { LETTERS_INBOX, stubLettersInboxEnv, testMail, testProxy } from "@/tests/gmail-sends";
import { readGmail } from "@/lib/jobs/gmail-reading.server";
import { submitLetter } from "../../app/api/email-your-mp/letters/mp-letters.server";
import { saveLetterReply } from "@/lib/server/outside-services/blobs.server";
import { recordOptOut } from "@/lib/supporters/opt-outs.server";
import { linkSupporters } from "@/lib/supporters/records.server";
import { keepStray } from "@/lib/broadcasts/waiting-room.server";
import { addAdmin } from "@/tests/notifications";
import { eraseSupporter } from "./erase.server";
import { type OnErasure, type PersonalTable, personalTables } from "./personal-tables";

// The register is held to what erasure does: someone with an email address
// and a number, and a row in every table it lists, is erased, and each
// table's rows are then as its entry says.

// Jane, as the fixture's Luma calendar has her, with the number she registered by there, and another she gave a
// form. Her records are linked by her email, so nothing but the records themselves says the numbers are hers.
const EMAIL = "jane.fixture@example.com";
const LUMA_NUMBER = "+447700900001";
const FORM_NUMBER = "+447700900123";
const NAME = "Jane Fixture";
/** What a row that still names her would hold. */
const NAMES_HER = [EMAIL, LUMA_NUMBER, FORM_NUMBER, NAME].map((detail) => `t::text ILIKE '%${detail}%'`).join(" OR ");

/** The rows the test adds for her, by the IDs its conditions find them by. */
type Seeded = {
  id: number;
  entry: number;
  letter: number;
  /** Her letter's own send to the MP. */
  letterSend: number;
  /** Her copy's send. */
  copySend: number;
  /** The sends erasure deletes: a link we emailed her, and our answer to her reply. */
  goneSends: number[];
  copy: number;
  reply: number;
  /** Our answer to her reply. */
  answer: number;
  /** A broadcast that has all gone, and a draft, each to those a search for her finds. */
  broadcast: number;
  draft: number;
  waiting: number;
  /** What we sent CiviCRM for her: those it has answered, for her address and for her number, and an opt-out it hasn't yet. */
  answered: number[];
  unanswered: number;
  /** A thread of one-off emails that's only hers, and one a politician wrote in too. */
  ownThread: number;
  sharedThread: number;
  filter: number;
};

/**
 * Which rows of each table are hers, as a condition on its rows `t`; and
 * those each of its entry's exceptions is about, in the same order. A new
 * entry in the register has no condition here until it's given one, and no
 * row until the test adds one, either of which fails.
 */
const HERS: Record<PersonalTable, { rows: (jane: Seeded) => string; except: ((jane: Seeded) => string)[] }> = {
  supporters: { rows: (jane) => `t.id = ${jane.id}`, except: [] },
  supporter_links: { rows: (jane) => `t.supporter_id = ${jane.id}`, except: [] },
  supporter_merges: { rows: (jane) => `t.into_id = ${jane.id}`, except: [] },
  notes: { rows: (jane) => `t.supporter_id = ${jane.id}`, except: [] },
  form_entries: { rows: () => `t.email_lower = '${EMAIL}'`, except: [] },
  form_entry_luma: { rows: (jane) => `t.entry_id = ${jane.entry}`, except: [] },
  signup_upload_entries: { rows: (jane) => `t.entry_id = ${jane.entry}`, except: [] },
  conference_signups: { rows: (jane) => `t.entry_id = ${jane.entry}`, except: [] },
  letters: { rows: (jane) => `t.id = ${jane.letter}`, except: [] },
  letters_from_supporters: { rows: (jane) => `t.id = ${jane.letter}`, except: [] },
  letter_events: { rows: (jane) => `t.letter_id = ${jane.letter}`, except: [] },
  letter_replies: { rows: (jane) => `t.letter_id = ${jane.letter}`, except: [] },
  letter_relays: { rows: (jane) => `t.letter_id = ${jane.letter}`, except: [] },
  proxies: { rows: () => `t.supporter_email = '${EMAIL}'`, except: [] },
  sends: {
    rows: (jane) => `t.id IN (${jane.goneSends.join(", ")})`,
    except: [(jane) => `t.id = ${jane.letterSend}`, (jane) => `t.id = ${jane.copySend}`],
  },
  email_sends: {
    rows: (jane) => `t.send_id IN (${jane.goneSends.join(", ")})`,
    except: [(jane) => `t.send_id IN (${jane.letterSend}, ${jane.copySend})`],
  },
  send_events: {
    rows: (jane) => `t.send_id = ${jane.copySend}`,
    except: [(jane) => `t.send_id IN (${jane.goneSends.join(", ")})`],
  },
  luma_people: { rows: () => "t.user_id = 'usr-fixture-1'", except: [] },
  luma_guests: { rows: () => "t.user_id = 'usr-fixture-1'", except: [] },
  luma_event_hosts: { rows: () => "t.user_id = 'usr-fixture-1'", except: [] },
  // The protest she hosts.
  luma_events: { rows: () => "t.id = 'evt-fixture-london-protest'", except: [] },
  luma_erased: { rows: () => "t.user_id = 'usr-fixture-1'", except: [] },
  civicrm_contacts: { rows: () => "t.contact_id = 101", except: [] },
  civicrm_erased: { rows: () => "t.contact_id = 101", except: [] },
  civicrm_updates: {
    rows: (jane) => `t.id IN (${jane.answered.join(", ")})`,
    except: [(jane) => `t.id = ${jane.unanswered}`],
  },
  whatsapp_erased: {
    rows: () => `t.number_hash IN (whatsapp_number_hash('${LUMA_NUMBER}'), whatsapp_number_hash('${FORM_NUMBER}'))`,
    except: [],
  },
  email_erased: { rows: () => `t.email_hash = email_hash('${EMAIL}')`, except: [] },
  opt_outs: { rows: () => `t.address IN ('${EMAIL}', '${FORM_NUMBER}')`, except: [] },
  email_problems: { rows: () => `t.address = '${EMAIL}'`, except: [] },
  email_blocks: { rows: () => `t.address = '${EMAIL}'`, except: [] },
  preference_links: { rows: () => "t.token_hash LIKE 'jane-%'", except: [] },
  open_letter_requests: { rows: () => "t.token_hash = 'jane-letter'", except: [] },
  open_letter_signatures: { rows: () => "t.college = 'Newnham'", except: [] },
  preference_choices: { rows: () => "t.wording = 'Yes, Jane'", except: [] },
  whatsapp_unreachable: { rows: () => `t.number = '${FORM_NUMBER}'`, except: [] },
  waiting_room: { rows: (jane) => `t.id = ${jane.waiting}`, except: [] },
  waiting_room_messages: { rows: (jane) => `t.person_id = ${jane.waiting}`, except: [] },
  unmatched_mail: { rows: () => "t.gmail_message_id = 'jane-unmatched'", except: [] },
  one_off_messages: { rows: () => "t.gmail_message_id LIKE 'jane-%'", except: [] },
  one_off_threads: { rows: (jane) => `t.id = ${jane.ownThread}`, except: [(jane) => `t.id = ${jane.sharedThread}`] },
  one_off_erased: { rows: () => "t.gmail_message_id LIKE 'jane-%'", except: [] },
  broadcast_messages: { rows: (jane) => `t.id = ${jane.copy}`, except: [] },
  broadcast_message_events: { rows: (jane) => `t.message_id = ${jane.copy}`, except: [] },
  broadcast_replies: { rows: (jane) => `t.id = ${jane.reply}`, except: [] },
  broadcast_answers: { rows: (jane) => `t.reply_id = ${jane.reply}`, except: [] },
  mailings: { rows: (jane) => `t.id = ${jane.broadcast}`, except: [(jane) => `t.id = ${jane.draft}`] },
  saved_filters: { rows: (jane) => `t.id = ${jane.filter}`, except: [] },
  audit_log: { rows: () => `t.action = 'erase supporter' OR t.details ->> 'address' = '${EMAIL}'`, except: [] },
};

/**
 * How many of `table`'s rows `where` finds. A table of the register that the
 * schema doesn't have fails the type check where it's handed in
 * (tests/columns.generated.ts).
 */
async function count(table: Table, where: string): Promise<number> {
  const [{ rows }] = await query<{ rows: number }>(`SELECT count(*)::int AS rows FROM ${table} t WHERE ${where}`);
  return rows;
}

/** Jane with a row in every table of the register. */
async function janeEverywhere(): Promise<Seeded> {
  await addTestMp();
  // From Luma: her account, her registrations, with a number, and the protest she hosts.
  await importFromLuma({ alone: false });
  // A member, as the CiviCRM import would save her.
  const since = "2026-09-12";
  await addRow("civicrm_contacts", {
    contact_id: 101,
    email: EMAIL,
    first_name: "Jane",
    last_name: "Fixture",
    phone: FORM_NUMBER,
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
  });
  // Her letter to her MP, from her proxy on the letters inbox, and the office's reply, kept and relayed to her.
  await submitLetter({
    campaign: "regulate-letter-pm",
    name: NAME,
    postcode: "zz9 9zz",
    address: "1 High Street",
    email: EMAIL,
    subject: "Please back a pause",
    letter: docFromMarkup("Dear Mr McTestface,\n\nPlease back a pause."),
    draftHash: "",
    consent: false,
    nickname: "",
    turnstileToken: "",
  });
  deliverToLettersInbox(testMail({ from: "test-mp@parliament.example", to: testProxy("jane.fixture") }));
  await readGmail("test");
  // A conference sign-up from an import of paper forms, with her other number: an entry with what hangs from one.
  const entry = await addRow("form_entries", {
    form: "pausecon-london-2027",
    name: NAME,
    email: EMAIL,
    phone: FORM_NUMBER,
    contact_consent: true,
  });
  await addRow("form_entry_luma", { entry_id: entry.id, event_id: "evt-march", status: "added" });
  const upload = await addRow("signup_uploads", {
    filename: "forms.csv",
    signed_on: "2026-11-01",
    imported: 1,
    held_back: 0,
    uploaded_by: "jo@pauseai.uk",
    uploaded_at: sql("now()"),
  });
  await addRow("signup_upload_entries", { entry_id: entry.id, upload_id: upload.id, new_entry: true });
  const conference = await addRow("conferences", { slug: "pausecon", name: "PauseCon", created_by: "jo@pauseai.uk" });
  await addRow("conference_signups", {
    conference_id: conference.id,
    entry_id: entry.id,
    answers: [{ question: "why", answer: "Worried" }],
  });
  await addRow("open_letter_signatures", { entry_id: entry.id, college: "Newnham" });
  await addRow("open_letter_requests", { token_hash: "jane-letter", email: EMAIL });
  await linkSupporters();
  const [{ id }] = await query<{ id: number }>(
    "SELECT DISTINCT supporter_id::int AS id FROM supporter_links WHERE matched_value = $1",
    [EMAIL],
  );
  const [{ letter, letterSend }] = await query<{ letter: number; letterSend: number }>(
    `SELECT s.id::int AS letter, e.id::int AS "letterSend" FROM letters_from_supporters s
       JOIN sends e ON e.letter_id = s.id AND e.purpose = 'letter'`,
  );
  await addRow("notes", { supporter_id: id, body: "Met her at the stall", written_by: "jo@pauseai.uk" });
  await addRow("supporter_merges", { from_id: id + 1000, into_id: id });

  // Under her address, and under each number.
  const problem = await addRow("email_problems", { address: EMAIL, reason: "gone", can_reset: true });
  await addRow("email_blocks", { address: EMAIL, problem_id: problem.id });
  const stopped = { address: EMAIL, source: "link" as const, unsubscribedAt: new Date() };
  // CiviCRM has answered the first of these, and not the second.
  await recordOptOut({ ...stopped, list: "newsletter", sourceRef: "jane-1" });
  const [{ answered }] = await query<{ answered: number }>(
    "UPDATE civicrm_updates SET status = 'accepted', answered_at = now() RETURNING id::int AS answered",
  );
  await recordOptOut({ ...stopped, list: "bulk", sourceRef: "jane-2" });
  const [{ unanswered }] = await query<{ unanswered: number }>(
    "SELECT id::int AS unanswered FROM civicrm_updates WHERE status IS NULL",
  );
  // A stop of texts to her number, which CiviCRM has answered too.
  const stop = await addRow("opt_outs", {
    address: FORM_NUMBER,
    list: "events",
    way: "text",
    source: "whatsapp",
    source_ref: "jane",
    unsubscribed_at: sql("now()"),
  });
  const byNumber = await addRow("civicrm_updates", {
    opt_out_id: stop.id,
    change: "do_not_sms",
    phone: FORM_NUMBER,
    occurred_at: sql("now()"),
    source: "pauseai.uk:whatsapp",
    status: "accepted",
    answered_at: sql("now()"),
  });
  await addRows(
    "preference_links",
    { token_hash: "jane-email", address: EMAIL, expires_at: sql("now()") },
    { token_hash: "jane-number", address: FORM_NUMBER, expires_at: sql("now()") },
  );
  await addRows(
    "preference_choices",
    { address: EMAIL, way: "email", topic: "volunteering", wording: "Yes, Jane" },
    { address: LUMA_NUMBER, way: "text", topic: "events", wording: "Yes, Jane" },
  );
  await addRow("whatsapp_unreachable", { number: FORM_NUMBER });
  // She wrote to our WhatsApp number, answering no text of ours: a chat in the waiting room.
  await keepStray({
    number: FORM_NUMBER,
    messageId: "wamid.jane",
    at: new Date(),
    kept: { kind: null, body: "Hello" },
    profileName: "Jane",
  });
  const [waiting] = await query<{ id: number }>("SELECT id::int AS id FROM waiting_room");
  await addRow("unmatched_mail", {
    account: "policy@pauseai.uk",
    gmail_message_id: "jane-unmatched",
    sender: EMAIL,
    subject: "About me",
  });
  const [linkSend] = await addEmailSends({
    purpose: "preferences-link",
    address: EMAIL,
    message_id: "jane-link",
    subject: `Your link, ${NAME}`,
  });

  // One-off emails: a thread that's only hers, and one where the politician's answer doesn't quote her address.
  const ownThread = await addRow("one_off_threads", { subject: "A question", latest_at: sql("now()") });
  const sharedThread = await addRow("one_off_threads", { subject: `From ${NAME}`, latest_at: sql("now()") });
  const oneOff = {
    account: "policy@pauseai.uk",
    gmail_thread_id: "t",
    from_address: EMAIL,
    addresses: [EMAIL],
    at: sql("now()"),
    size: 1,
  };
  await addRows(
    "one_off_messages",
    { ...oneOff, thread_id: ownThread.id, gmail_message_id: "jane-own", blob_key: "one-off/jane-own" },
    { ...oneOff, thread_id: sharedThread.id, gmail_message_id: "jane-shared", blob_key: "one-off/jane-shared" },
    {
      ...oneOff,
      thread_id: sharedThread.id,
      gmail_message_id: "mp-answer",
      blob_key: "one-off/mp-answer",
      from_address: "test-mp@parliament.example",
      addresses: ["test-mp@parliament.example"],
    },
  );

  // A broadcast to those a search for her finds, which has all gone, and a draft to the same; her copy of the
  // first, what became of the copy, her reply and our answer.
  const searched = {
    title: "News",
    topic: "newsletter",
    filter: { list: "supporters", params: { q: EMAIL } },
    body: {},
    created_by: "jo@pauseai.uk",
  };
  const [broadcast, draft] = await addRows(
    "mailings",
    { ...searched, state: "sent", sent_from: "hello@pauseai.uk", from_name: "PauseAI UK", due_at: sql("now()") },
    searched,
  );
  const copy = await addRow("broadcast_messages", {
    mailing_id: broadcast.id,
    supporter_id: id,
    address: EMAIL,
    merge_values: { name: NAME },
  });
  const [copySend] = await addEmailSends({
    purpose: "broadcast",
    address: EMAIL,
    message_id: "jane-copy",
    subject: `News for ${NAME}`,
    broadcast_message_id: copy.id,
  });
  await addRow("send_events", {
    send_id: copySend.id,
    kind: "bounced",
    details: { reason: `550 5.1.1 <${EMAIL}>: Recipient address rejected` },
  });
  await addRow("broadcast_message_events", {
    message_id: copy.id,
    kind: "opted-out",
    details: { reason: `Complaint from ${EMAIL}` },
  });
  await saveLetterReply("hello@pauseai.uk/jane-reply.eml.gz", Buffer.from("x"));
  const reply = await addRow("broadcast_replies", {
    message_id: copy.id,
    received_at: sql("now()"),
    from_address: EMAIL,
    subject: "Re: News",
    account: "hello@pauseai.uk",
    gmail_message_id: "jane-reply",
    gmail_thread_id: "t-reply",
    blob_key: "hello@pauseai.uk/jane-reply.eml.gz",
  });
  const answer = await addRow("broadcast_answers", {
    reply_id: reply.id,
    draft_id: sql("gen_random_uuid()"),
    body: {},
    sent_at: sql("now()"),
  });
  const [answerSend] = await addEmailSends({
    purpose: "broadcast-answer",
    address: EMAIL,
    message_id: "jane-answer",
    subject: "Re: News",
    broadcast_answer_id: answer.id,
  });
  await addRow("send_events", { send_id: answerSend.id, kind: "delivered" });

  const filter = await addRow("saved_filters", {
    list: "supporters",
    name: `Supporters: Search ${EMAIL}`,
    params: { q: EMAIL },
    created_by: "sam@pauseai.uk",
  });
  // An opt-out staff recorded for her, as the log keeps it.
  await addAuditEntry("jo@pauseai.uk", "record opt-out", {
    address: EMAIL,
    list: "events",
    way: "email",
    how: "phone",
  });
  return {
    id,
    entry: entry.id,
    letter,
    letterSend,
    copySend: copySend.id,
    goneSends: [linkSend.id, answerSend.id],
    copy: copy.id,
    reply: reply.id,
    answer: answer.id,
    broadcast: broadcast.id,
    draft: draft.id,
    waiting: waiting.id,
    answered: [answered, byNumber.id],
    unanswered,
    ownThread: ownThread.id,
    sharedThread: sharedThread.id,
    filter: filter.id,
  };
}

/** Whether erasure leaves rows with this outcome in the table, whatever it takes out of them. */
const stays = (onErasure: OnErasure) => onErasure.rows !== "deleted";

/** Whether rows with this outcome may still name her afterwards. */
const mayNameHer = (onErasure: OnErasure) => onErasure.rows === "kept" || onErasure.rows === "not reached";

/**
 * What's wrong with `table`'s rows `where` finds, of which there were
 * `before`, now that she's erased, by what the register says becomes of them.
 */
async function wrongAfter(table: Table, where: string, before: number, onErasure: OnErasure): Promise<string[]> {
  const after = await count(table, where);
  const wrong: string[] = [];
  // A row the erasure writes itself, an ID kept so she isn't copied back, is there only afterwards.
  if (before === 0 && !mayNameHer(onErasure)) wrong.push(`${table}: the test adds no row of hers (${where})`);
  if (stays(onErasure) && after === 0) wrong.push(`${table}: ${onErasure.rows}, but no row of hers is left (${where})`);
  if (!stays(onErasure) && after > 0) wrong.push(`${table}: deleted, but ${after} of her rows are left (${where})`);
  if (onErasure.rows === "blanked") {
    for (const column of onErasure.columns) {
      const held = await count(table, `(${where}) AND t.${column} IS NOT NULL`);
      if (held > 0) wrong.push(`${table}.${column}: blanked, but a row of hers still holds it`);
    }
  }
  if (!mayNameHer(onErasure) && (await count(table, `(${where}) AND (${NAMES_HER})`)) > 0) {
    wrong.push(`${table}: ${onErasure.rows}, but a row of hers still names her`);
  }
  return wrong;
}

describeWithDatabase("the register of personal tables", () => {
  useTestDatabase();
  beforeEach(async () => {
    stubLettersInboxEnv();
    resetLettersInbox();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await connectTestGmail(LETTERS_INBOX);
    // On All for letters, so the MP's reply to check is emailed to them.
    await addAdmin();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  // One test for every table of the register, so it adds a row to each and then asks each table what's left.
  it("says what erasing someone does to their rows in every table it lists, found by their email or by their number", async () => {
    const jane = await janeEverywhere();
    // Linked by her email alone.
    expect(await query("SELECT DISTINCT matched_by FROM supporter_links WHERE supporter_id = $1", [jane.id])).toEqual([
      { matched_by: "email" },
    ]);

    const seeded: { table: PersonalTable; where: string; before: number; onErasure: OnErasure }[] = [];
    const unseeded: string[] = [];
    for (const [table, entry] of personalTables()) {
      const hers = HERS[table];
      seeded.push({
        table,
        where: hers.rows(jane),
        before: await count(table, hers.rows(jane)),
        onErasure: entry.onErasure,
      });
      // Each exception of an entry has rows for it.
      expect(hers.except.length, `${table}'s exceptions`).toBe(entry.except.length);
      for (const [i, except] of entry.except.entries()) {
        const where = hers.except[i](jane);
        seeded.push({ table, where, before: await count(table, where), onErasure: except.onErasure });
      }
      // A table found by an address has a row under her email, and one under a number, whichever it can hold.
      if (entry.found.by !== "address") continue;
      if (entry.found.email && (await count(table, `t.${entry.found.email} = '${EMAIL}'`)) === 0) {
        unseeded.push(`${table}.${entry.found.email}: no row under her email`);
      }
      const numbers = `t.${entry.found.number} IN ('${LUMA_NUMBER}', '${FORM_NUMBER}')`;
      if (entry.found.number && (await count(table, numbers)) === 0) {
        unseeded.push(`${table}.${entry.found.number}: no row under a number of hers`);
      }
    }
    expect(unseeded).toEqual([]);

    expect(await eraseSupporter(jane.id, "ICO-1", "jo@pauseai.uk")).toMatchObject({ notCleared: [] });

    const wrong: string[] = [];
    for (const { table, where, before, onErasure } of seeded) {
      wrong.push(...(await wrongAfter(table, where, before, onErasure)));
    }
    expect(wrong).toEqual([]);

    // Nothing else in the database names her: only the tables the register says keep rows of hers, or aren't
    // reached. A table that isn't in the register holds no one, so mustn't.
    const mayName = new Set<string>(
      personalTables()
        .filter(
          ([, entry]) => mayNameHer(entry.onErasure) || entry.except.some((except) => mayNameHer(except.onErasure)),
        )
        .map(([table]) => table),
    );
    const every = await query<{ table: Table }>(
      "SELECT tablename AS table FROM pg_tables WHERE schemaname = 'public' ORDER BY 1",
    );
    const naming: string[] = [];
    for (const { table } of every) {
      if (!mayName.has(table) && (await count(table, NAMES_HER)) > 0) naming.push(table);
    }
    expect(naming).toEqual([]);
  });
});
