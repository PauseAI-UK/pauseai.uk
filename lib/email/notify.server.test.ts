import { afterEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { ADMIN, notifications, toStaff } from "@/tests/notifications";
import { addTestLetter, addTestMp, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { query } from "@/lib/server/db.server";
import { watch } from "./watchers.server";
import { addressBlocked, notifyIfPoliticianBlocked } from "./address-notifications.server";
import { addTemplate } from "@/tests/broadcast-fixtures";
import {
  defineKind,
  endWhenGone,
  ended,
  notify,
  notifyAfresh,
  stripsOf,
  sweepNotifications,
  waitingByPage,
  type OpenNotification,
} from "./notify.server";
import { emailCopy } from "./copy";

const ADDRESS = "test-mp@parliament.example";
const JO = "jo@pauseai.uk";
const SAM = "sam@pauseai.uk";
const KIM = "kim@pauseai.uk";

afterEach(() => vi.unstubAllEnvs());

/** Blocks `address`, by a hard bounce read from `gmail`'s mailbox if given. */
async function block(address = ADDRESS, gmail?: { account: string; id: string }) {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO email_problems (address, kind, reason, can_reset, details, gmail_message_id)
     VALUES ($1, 'hard', 'Unknown user', true, $2, $3) RETURNING id::int AS id`,
    [address, gmail ? { account: gmail.account } : {}, gmail?.id ?? null],
  );
  await query("INSERT INTO email_blocks (address, problem_id) VALUES ($1, $2)", [address, id]);
}

/** A mailing to politicians made by `by`, with a letter of `status` to politician `mp`: the mailing's ID. */
async function mailingTo(mp: number, status: string, by = SAM): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO mailings (title, audience, channel, filter, body, created_by, state)
     VALUES ('Debate', 'politicians', 'email', '{}', '{}', $1, 'draft') RETURNING id::int AS id`,
    [by],
  );
  const [{ letter }] = await query<{ letter: number }>(
    "INSERT INTO letters (kind, notable_person_id, status) VALUES ('pauseai', $1, $2) RETURNING id::int AS letter",
    [mp, status],
  );
  await query("INSERT INTO letters_from_pauseai (id, mailing_id) VALUES ($1, $2)", [letter, id]);
  return id;
}

/** Who each email notification went to, and whether it's gone. */
const sends = () =>
  query<{ recipient: string; sent: boolean }>(
    "SELECT recipient, sent_at IS NOT NULL AS sent FROM notification_sends ORDER BY recipient",
  );

describeWithDatabase("notifications", () => {
  useTestDatabase();

  it("opens one for a blocked politician's address, emailed once to whoever watches a mailing or campaign with a letter held for it, and to the admins, as nobody deals with letters", async () => {
    const sent = await notifications();
    for (const email of [JO, SAM, KIM]) await saveStaffAccount(email, [], "test");
    const mp = await addTestMp();
    // A campaign letter waiting for the address, whose campaign Jo watches.
    const queued = await addTestLetter({ politicianId: mp, status: "queued", campaign: "regulate-letter-pm" });
    expect(queued).toBeGreaterThan(0);
    await watch({ campaign: "regulate-letter-pm" }, JO, "created");
    // A mailing whose letter bounced from it, which Sam watches; and one whose letter went, which Kim watches.
    await watch({ mailing: await mailingTo(mp, "bounced") }, SAM, "created");
    await watch({ mailing: await mailingTo(mp, "sent", KIM) }, KIM, "created");
    await block(ADDRESS, { account: JO, id: "g1" });
    await notifyIfPoliticianBlocked(ADDRESS, undefined);
    await notifyIfPoliticianBlocked(ADDRESS, undefined);
    const words = emailCopy.addressBlocked;
    expect(sent).toEqual([
      expect.objectContaining({
        To: toStaff(ADMIN, JO, SAM),
        Subject: words.title("Testy McTestface MP"),
        TextBody: [
          words.detail,
          "",
          words.address(ADDRESS),
          words.said("Unknown user"),
          words.bounce("https://mail.google.com/mail/?authuser=jo%40pauseai.uk#all/g1"),
          "",
          `${words.action}: https://pauseai.uk/staff/politicians/${mp}`,
        ].join("\n"),
      }),
    ]);
    expect(await sends()).toEqual([
      { recipient: ADMIN, sent: true },
      { recipient: JO, sent: true },
      { recipient: SAM, sent: true },
    ]);
    // It waits on Addresses to fix: theirs who watch, and others' for the rest.
    expect(await waitingByPage(JO)).toEqual({ mpEmails: { yours: 1, others: 0 } });
    expect(await waitingByPage(KIM)).toEqual({ mpEmails: { yours: 0, others: 1 } });
    // Its strip: Sam's and Jo's, each by why they watch, the admin's as they deal with letters, and someone else's for Kim.
    const [strip] = await stripsOf([addressBlocked], SAM);
    expect(strip).toMatchObject({
      title: words.title("Testy McTestface MP"),
      href: `/staff/politicians/${mp}`,
      tone: "red",
      yours: true,
      count: 1,
      news: false,
    });
    expect(strip.people).toEqual([
      { email: SAM, why: "created" },
      { email: JO, why: "created" },
      { email: ADMIN, why: "deals with" },
    ]);
    expect((await stripsOf([addressBlocked], KIM)).map((one) => one.yours)).toEqual([false]);
  });

  it("opens none for an address that isn't blocked, or isn't a politician's in office", async () => {
    const sent = await notifications();
    await addTestMp();
    await notifyIfPoliticianBlocked(ADDRESS, undefined);
    await block("someone@example.org");
    await notifyIfPoliticianBlocked("someone@example.org", undefined);
    expect(sent).toEqual([]);
    expect(await query("SELECT 1 FROM notifications")).toEqual([]);
  });

  it("sends one that failed at the next sweep, and ends one no longer true, for everyone", async () => {
    const sent = await notifications();
    await addTestMp();
    await addTestPolitician({ name: "Other MP", email: "other-mp@parliament.example", airtableId: "recOther" });
    await block();
    await block("other-mp@parliament.example");
    // Postmark is down for the first.
    server.use(
      http.post("https://api.postmarkapp.com/email", () => HttpResponse.json({ Message: "Down" }, { status: 500 }), {
        once: true,
      }),
    );
    await notifyIfPoliticianBlocked(ADDRESS, undefined);
    await notifyIfPoliticianBlocked("other-mp@parliament.example", undefined);
    expect(sent).toHaveLength(1);
    expect(await sends()).toEqual([
      { recipient: ADMIN, sent: false },
      { recipient: ADMIN, sent: true },
    ]);
    await sweepNotifications([addressBlocked], undefined);
    expect(sent.map((email) => email.Subject)).toEqual([
      emailCopy.addressBlocked.title("Other MP"),
      emailCopy.addressBlocked.title("Testy McTestface MP"),
    ]);
    expect(await sends()).toEqual([
      { recipient: ADMIN, sent: true },
      { recipient: ADMIN, sent: true },
    ]);
    // The MP's address changes, and the other's is unblocked, which deletes its notification with the block.
    await query("UPDATE notable_people SET email = 'new@parliament.example' WHERE email = $1", [ADDRESS]);
    await query("DELETE FROM email_blocks WHERE address = 'other-mp@parliament.example'");
    await sweepNotifications([addressBlocked], undefined);
    expect(await query("SELECT blocked_address, ended_how FROM notifications")).toEqual([
      { blocked_address: ADDRESS, ended_how: "done" },
    ]);
    expect(await waitingByPage(JO)).toEqual({});
    // Sent again, nothing more goes.
    await sweepNotifications([addressBlocked], undefined);
    expect(sent).toHaveLength(2);
  });

  it("emails whoever deals with a category, or the admins where nobody does, each by what they asked for", async () => {
    const sent = await notifications();
    for (const email of [JO, SAM, KIM]) await saveStaffAccount(email, [], "test");
    const kind = defineKind({
      kind: "unmatched-mail",
      look: async () => "found",
      words: () => ({ title: "Mail", detail: "", action: "Open", href: "/staff/emails" }),
      sweep: async () => undefined,
    });
    const told = async () => {
      sent.length = 0;
      await notifyAfresh(kind, { nothing: true }, { messages: 1 }, undefined);
      return sent.map((email) => email.To);
    };
    const asks = (email: string, byEmail: string) =>
      query(
        `INSERT INTO notification_settings (email, category, by_email) VALUES ($1, 'letters', $2)
         ON CONFLICT (email, category) DO UPDATE SET by_email = EXCLUDED.by_email`,
        [email, byEmail],
      );
    // Kim asked for everything about letters, and nobody deals with them, so they're the admin's.
    await asks(KIM, "everything");
    expect(await told()).toEqual([toStaff(ADMIN, KIM)]);
    // Once Jo deals with them, they're Jo's, not the admin's.
    await query("INSERT INTO deals_with (email, category) VALUES ($1, 'letters')", [JO]);
    expect(await told()).toEqual([toStaff(JO, KIM)]);
    expect((await stripsOf([kind], JO)).map((strip) => [strip.yours, strip.people])).toEqual([
      [true, [{ email: JO, why: "deals with" }]],
    ]);
    // Jo asks for nothing, and Kim too.
    await asks(JO, "nothing");
    await asks(KIM, "nothing");
    expect(await told()).toEqual([]);
    // But what must reach goes to whoever deals with it, whatever they asked for.
    const mustReach = defineKind({ ...kind, kind: "address-blocked" });
    await notify(mustReach, { nothing: true }, {}, undefined);
    expect(sent.map((email) => email.To)).toEqual([JO]);
  });

  it("emails only those who can open its page, and a Gmail's only to its owner", async () => {
    const sent = await notifications();
    for (const email of [SAM, KIM]) await saveStaffAccount(email, [], "test");
    await query(
      "INSERT INTO notification_settings (email, category, by_email) VALUES ($1, 'technical', 'everything')",
      [KIM],
    );
    const errors = defineKind({
      kind: "error-seen",
      look: async () => "found",
      words: () => ({ title: "Error", detail: "", action: "See", href: "/staff/errors" }),
      sweep: async () => undefined,
    });
    // Kim asked for everything technical, but can't open Errors.
    await notify(errors, { nothing: true }, {}, undefined);
    const gmail = defineKind({ ...errors, kind: "gmail-disconnected" });
    // Nor anyone else's own page, so a Gmail's is Sam's alone, though the admin deals with technical.
    await notify(gmail, { gmailAccount: SAM }, {}, undefined);
    expect(sent.map((email) => email.To)).toEqual([ADMIN, SAM]);
    expect((await stripsOf([gmail], SAM)).map((strip) => strip.people)).toEqual([[{ email: SAM, why: null }]]);
  });

  it("emails the admins what nobody deals with, though they can't open its page", async () => {
    const sent = await notifications();
    await query("UPDATE staff_accounts SET permissions = '{admin}' WHERE email = $1", [ADMIN]);
    await saveStaffAccount(JO, ["supporters"], "test");
    const alert = defineKind({
      kind: "whatsapp-alert",
      look: async () => "found",
      words: () => ({ title: "Alert", detail: "", action: "See", href: "/staff/broadcasts" }),
      sweep: async () => undefined,
    });
    // Nobody deals with broadcasts, so the admin gets it, though only those with supporters can open Broadcasts.
    await notify(alert, { nothing: true }, {}, undefined);
    // Once Jo deals with broadcasts, it's Jo's alone.
    await query("INSERT INTO deals_with (email, category) VALUES ($1, 'broadcasts')", [JO]);
    await notifyAfresh(alert, { nothing: true }, {}, undefined);
    expect(sent.map((email) => email.To)).toEqual([ADMIN, JO]);
  });

  it("shows a strip as theirs who watch what it's about, before others'", async () => {
    await notifications();
    await saveStaffAccount(SAM, [], "test");
    const mp = await addTestMp();
    const watched = await mailingTo(mp, "scheduled");
    const other = await mailingTo(mp, "scheduled", KIM);
    await watch({ mailing: watched }, SAM, "created");
    // A kind about a mailing, as one would declare it.
    const kind = defineKind({
      kind: "mailing-replies",
      look: async ({ mailingId }) => mailingId,
      words: (id) => ({ title: `Mailing ${id}`, detail: "", action: "", href: "" }),
      sweep: async () => undefined,
    });
    await notify(kind, { mailing: other }, { replies: 2 }, undefined);
    await notify(kind, { mailing: watched }, { replies: 1 }, undefined);
    expect((await stripsOf([kind], SAM)).map((strip) => [strip.title, strip.yours, strip.count])).toEqual([
      [`Mailing ${watched}`, true, 1],
      [`Mailing ${other}`, false, 2],
    ]);
  });

  it("is for the watchers of the broadcasts on a template it's about", async () => {
    const sent = await notifications();
    // Broadcasts are for those with the supporters permission: Kim hasn't it, so isn't emailed, though they watch.
    for (const email of [JO, SAM]) await saveStaffAccount(email, ["supporters"], "test");
    await saveStaffAccount(KIM, [], "test");
    const template = await addTemplate("event_invite");
    const [{ text }] = await query<{ text: number }>(
      `INSERT INTO mailings (title, audience, channel, filter, body, created_by, state, template_id, topic)
       VALUES ('Invite', 'supporters', 'text', '{}', '{}', $1, 'draft', $2, 'events') RETURNING id::int AS text`,
      [SAM, template],
    );
    await watch({ mailing: text }, SAM, "created");
    await watch({ mailing: text }, KIM, "pressed watch");
    const kind = defineKind({
      kind: "template-approved",
      look: async ({ templateId }) => templateId,
      words: (id) => ({ title: `Template ${id}`, detail: "Approved", action: "See", href: "/staff/broadcasts" }),
      sweep: async () => undefined,
    });
    await notify(kind, { template }, {}, undefined);
    expect(sent.map((email) => [email.Subject, email.To])).toEqual([[`Template ${template}`, toStaff(ADMIN, SAM)]]);
    expect((await stripsOf([kind], SAM)).map((strip) => strip.people)).toEqual([
      [
        { email: SAM, why: "created" },
        { email: KIM, why: "pressed watch" },
        { email: ADMIN, why: "deals with" },
      ],
    ]);
    expect(await waitingByPage(JO)).toEqual({ broadcasts: { yours: 0, others: 1 } });
  });

  it("opens one quietly, leaving one open as it is, and emails one open again to everyone it's for", async () => {
    const sent = await notifications();
    await query(
      "INSERT INTO errors_seen (id, key, kind, route, name, words, latest_words) OVERRIDING SYSTEM VALUE VALUES (7, 'k', 'route', '/api', 'Error', 'W', 'W')",
    );
    const kind = defineKind({
      kind: "error-seen",
      look: async ({ errorId, facts }) => ({ errorId, facts }),
      words: ({ errorId }, facts) => ({
        title: `Error ${errorId}`,
        detail: `Since: ${facts.happenings ?? "new"}`,
        action: "See",
        href: "/staff/errors",
      }),
      sweep: async () => undefined,
    });
    const facts = async () => (await query<{ facts: object }>("SELECT facts FROM notifications"))[0].facts;
    await notify(kind, { error: 7 }, { happenings: 1 }, undefined, { quiet: true });
    expect(sent).toEqual([]);
    expect(await sends()).toEqual([]);
    await notify(kind, { error: 7 }, { happenings: 5 }, undefined, { quiet: true });
    expect(await facts()).toEqual({ happenings: 1 });
    // Not quiet: the new facts, and with `again`, an email though it was open.
    await notify(kind, { error: 7 }, { happenings: 2 }, undefined);
    expect(sent).toEqual([]);
    await notify(kind, { error: 7 }, { happenings: 3 }, undefined, { again: true });
    await notify(kind, { error: 7 }, { happenings: 4 }, undefined, { again: true });
    expect(sent.map((email) => email.TextBody.split("\n")[0])).toEqual(["Since: 3", "Since: 4"]);
    expect(await sends()).toEqual([{ recipient: ADMIN, sent: true }]);
    expect(await query("SELECT 1 FROM notifications")).toHaveLength(1);
  });

  it("opens one about nothing afresh, ending the one open, so each is emailed; and ends one its lookup no longer finds", async () => {
    const sent = await notifications();
    const look = async ({ facts }: Pick<OpenNotification, "facts">) => facts.alert;
    const kind = defineKind({
      kind: "whatsapp-alert",
      look,
      words: (alert) => ({ title: alert.field, detail: "", action: "See", href: "https://example.org" }),
      sweep: endWhenGone("whatsapp-alert", look, () => ({ nothing: true })),
    });
    await notifyAfresh(kind, { nothing: true }, { alert: { field: "first", value: {} } }, undefined);
    await notifyAfresh(kind, { nothing: true }, { alert: { field: "second", value: {} } }, undefined);
    expect(sent.map((email) => email.Subject)).toEqual(["first", "second"]);
    expect(
      await query("SELECT facts->'alert'->>'field' AS field, ended_how AS how FROM notifications ORDER BY id"),
    ).toEqual([
      { field: "first", how: "done" },
      { field: "second", how: null },
    ]);
    // Still found, the sweep leaves it; once not, it ends it.
    await sweepNotifications([kind], undefined);
    expect(await query("SELECT 1 FROM notifications WHERE ended_at IS NULL")).toHaveLength(1);
    await query("UPDATE notifications SET facts = '{}'");
    await sweepNotifications([kind], undefined);
    expect(await query("SELECT 1 FROM notifications WHERE ended_at IS NULL")).toEqual([]);
    // Ending one that isn't open changes nothing.
    await ended("whatsapp-alert", { nothing: true });
  });

  it("adds a kind's email lines after its other extra lines, in the email alone", async () => {
    const sent = await notifications();
    const kind = defineKind({
      kind: "unmatched-mail",
      look: async () => "found",
      words: () => ({ title: "Mail", detail: "Detail", action: "Open", href: "https://example.org", extra: ["Extra"] }),
      emailLines: async (found) => [`Read ${found}`],
      sweep: async () => undefined,
    });
    const plain = defineKind({
      kind: "letters-not-understood",
      look: async () => "found",
      words: () => ({ title: "Bounced", detail: "Detail", action: "Open", href: "https://example.org" }),
      emailLines: async () => ["Only line"],
      sweep: async () => undefined,
    });
    await notify(kind, { nothing: true }, { messages: 1 }, undefined);
    await notify(plain, { nothing: true }, {}, undefined);
    expect(sent.map((email) => email.TextBody)).toEqual([
      ["Detail", "", "Extra", "Read found", "", "Open: https://example.org"].join("\n"),
      ["Detail", "", "Only line", "", "Open: https://example.org"].join("\n"),
    ]);
    expect(JSON.stringify(await stripsOf([kind, plain], JO))).not.toContain("Read found");
  });
});
