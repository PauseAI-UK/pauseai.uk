import { staffHref } from "@/lib/staff-links";
import { ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { onLiveSiteAt } from "@/tests/site";
import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { ADMIN, footed, notifications, toStaff } from "@/tests/notifications";
import {
  addRow,
  addRows,
  addStaff,
  addTestLetter,
  addTestMp,
  addTestPolitician,
  ALL_BUT_ADMIN,
  describeWithDatabase,
  useTestDatabase,
} from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { watch } from "@/lib/notifications/watchers.server";
import { addressBlocked, notifyIfPoliticianBlocked } from "./address-notifications.server";
import { addTemplate } from "@/tests/broadcast-fixtures";
import { notify, notifyAfresh, sweepNotifications } from "./notify.server";
import {
  ABOUTS,
  defineKind,
  endWhenGone,
  ended,
  stripsOf,
  stripsOnPage,
  stripsOnRecord,
  waitingByPart,
  type OpenNotification,
} from "@/lib/notifications/records.server";
import { emailCopy } from "./copy";

const ADDRESS = "test-mp@parliament.example";
const JO = "jo@pauseai.uk";
const SAM = "sam@pauseai.uk";
const ALEX = "alex@pauseai.uk";
const KIM = "kim@pauseai.uk";

afterEach(() => vi.unstubAllEnvs());

/** Blocks `address`, by a hard bounce read from `gmail`'s mailbox if given. */
async function block(address = ADDRESS, gmail?: { account: string; id: string }) {
  const { id } = await addRow("email_problems", {
    address,
    reason: "Unknown user",
    can_reset: true,
    details: gmail ? { account: gmail.account } : {},
    gmail_message_id: gmail?.id ?? null,
  });
  await addRow("email_blocks", { address, problem_id: id });
}

/** A mailing to politicians made by `by`, with a letter of `status` to politician `mp`: the mailing's ID. */
async function mailingTo(mp: number, status: string, by = SAM): Promise<number> {
  const { id } = await addRow("mailings", {
    provider: "gmail",
    title: "Debate",
    audience: "politicians",
    filter: {},
    body: {},
    created_by: by,
  });
  const { id: letter } = await addRow("letters", { kind: "pauseai", notable_person_id: mp, status });
  await addRow("letters_from_pauseai", { id: letter, mailing_id: id });
  return id;
}

/** Who each email notification went to, and whether it's gone. */
const sends = () =>
  query<{ recipient: string; sent: boolean }>(
    "SELECT recipient, sent_at IS NOT NULL AS sent FROM notification_sends ORDER BY recipient",
  );

describeWithDatabase("notifications", () => {
  useTestDatabase();

  it("say what they're about in the columns ABOUTS lists, as the database's check and index have them, each of its type", async () => {
    const columns = ABOUTS.map(({ column }) => column);
    const [check] = await query<{ definition: string }>(
      `SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conname = 'notifications_about_one'`,
    );
    expect(check.definition).toBe(`CHECK ((num_nonnulls(${columns.join(", ")}) <= 1))`);
    const [index] = await query<{ definition: string }>(
      `SELECT indexdef AS definition FROM pg_indexes WHERE indexname = 'notifications_open'`,
    );
    expect(index.definition).toContain(`(kind, ${columns.join(", ")}, ((facts ->> 'job'::text)), org_id)`);
    const types = await query<{ column: string; type: string }>(
      `SELECT column_name AS column, data_type AS type FROM information_schema.columns
       WHERE table_name = 'notifications' AND column_name = ANY($1)`,
      [columns],
    );
    expect(Object.fromEntries(types.map(({ column, type }) => [column, type]))).toEqual(
      Object.fromEntries(ABOUTS.map(({ column, type }) => [column, type])),
    );
  });

  it("opens one for a blocked politician's address, emailed once to whoever watches a mailing or campaign with a letter held for it, and to whoever's on All for either", async () => {
    const sent = await notifications();
    for (const email of [JO, SAM, KIM]) await addStaff(email);
    const mp = await addTestMp();
    // A campaign letter waiting for the address, whose campaign Jo watches.
    const queued = await addTestLetter({ politicianId: mp, status: "queued", campaign: "regulate-letter-pm" });
    expect(queued).toBeGreaterThan(0);
    await watch({ campaign: "regulate-letter-pm" }, JO, "created");
    // A mailing whose letter bounced from it, which Sam watches; and one whose letter went, which Kim watches.
    await watch({ mailing: await mailingTo(mp, "bounced") }, SAM, "created");
    await watch({ mailing: await mailingTo(mp, "sent", KIM) }, KIM, "created");
    await block(ADDRESS, { account: JO, id: "g1" });
    await notifyIfPoliticianBlocked(ADDRESS);
    await notifyIfPoliticianBlocked(ADDRESS);
    const words = emailCopy.addressBlocked;
    const BOUNCE = "https://mail.google.com/mail/?authuser=jo%40pauseai.uk#all/g1";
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
          `${words.action}: https://pauseai.uk/staff/politicians/people/${mp}`,
          "",
          "-- ",
          `${emailCopy.notificationFooter}: https://pauseai.uk/staff/me#notifications`,
        ].join("\n"),
        // In the HTML, its button's words are the link, and the foot is small and grey, under a line.
        HtmlBody: [
          `<p>${words.detail}</p>`,
          `<p>${words.address(ADDRESS)}<br>${words.said("Unknown user")}<br>${words.bounce(`<a href="${BOUNCE}">${BOUNCE}</a>`)}</p>`,
          `<p><a href="https://pauseai.uk/staff/politicians/people/${mp}">${words.action}</a></p>`,
          `<hr style="border:0;border-top:1px solid #dddddd">`,
          `<p style="color:#666666;font-size:13px"><a href="https://pauseai.uk/staff/me#notifications" style="color:#666666">${emailCopy.notificationFooter}</a></p>`,
        ].join("\n"),
      }),
    ]);
    expect(await sends()).toEqual([
      { recipient: ADMIN, sent: true },
      { recipient: JO, sent: true },
      { recipient: SAM, sent: true },
    ]);
    // It waits on Addresses to fix: theirs who watch, and others' for the rest.
    expect(await waitingByPart(JO)).toEqual({ "politicians/addresses-to-fix": { yours: 1, others: 0 } });
    expect(await waitingByPart(KIM)).toEqual({ "politicians/addresses-to-fix": { yours: 0, others: 1 } });
    // Its strip: Sam's and Jo's, each by why they watch, the admin's as they're on All for Addresses to fix, and
    // someone else's for Kim.
    const [strip] = await stripsOf({ kinds: [addressBlocked] }, SAM);
    expect(strip).toMatchObject({
      title: words.title("Testy McTestface MP"),
      href: staffHref.politician(mp),
      tone: "red",
      yours: true,
      count: 1,
      news: false,
    });
    expect(strip.people).toEqual([
      { email: SAM, why: "created", part: "politicians/addresses-to-fix" },
      { email: JO, why: "created", part: "politicians/addresses-to-fix" },
      { email: ADMIN, why: "deals with", part: "politicians/addresses-to-fix" },
    ]);
    expect((await stripsOf({ kinds: [addressBlocked] }, KIM)).map((one) => one.yours)).toEqual([false]);
  });

  it("opens none for an address that isn't blocked, or isn't a politician's in office", async () => {
    const sent = await notifications();
    await addTestMp();
    await notifyIfPoliticianBlocked(ADDRESS);
    await block("someone@example.org");
    await notifyIfPoliticianBlocked("someone@example.org");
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
    await notifyIfPoliticianBlocked(ADDRESS);
    await notifyIfPoliticianBlocked("other-mp@parliament.example");
    expect(sent).toHaveLength(1);
    expect(await sends()).toEqual([
      { recipient: ADMIN, sent: false },
      { recipient: ADMIN, sent: true },
    ]);
    await sweepNotifications([addressBlocked]);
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
    await sweepNotifications([addressBlocked]);
    expect(await query("SELECT blocked_address, ended_how FROM notifications")).toEqual([
      { blocked_address: ADDRESS, ended_how: "done" },
    ]);
    expect(await waitingByPart(JO)).toEqual({});
    // Sent again, nothing more goes.
    await sweepNotifications([addressBlocked]);
    expect(sent).toHaveLength(2);
  });

  it("emails whoever's on All for its part, but those who asked not to be emailed about it", async () => {
    const sent = await notifications();
    for (const email of [JO, SAM, KIM]) await addStaff(email);
    const kind = defineKind({
      kind: "unmatched-mail",
      look: async () => "found",
      words: () => ({ title: "Mail", detail: "", action: "Open", href: staffHref.correspondence }),
      sweep: async () => undefined,
    });
    const told = async () => {
      sent.length = 0;
      await notifyAfresh(kind, { nothing: true }, { messages: 1 });
      return sent.map((email) => email.To);
    };
    const notEmailed = (email: string) => addRow("not_emailed", { email, part: "politicians/correspondence" });
    // The admin is on All for Correspondence, and nobody else.
    expect(await told()).toEqual([ADMIN]);
    await addRow("deals_with", { email: JO, part: "politicians/correspondence" });
    expect(await told()).toEqual([toStaff(ADMIN, JO)]);
    expect((await stripsOf({ kinds: [kind] }, JO)).map((strip) => [strip.yours, strip.people])).toEqual([
      [
        true,
        [
          { email: JO, why: "deals with", part: "politicians/correspondence" },
          { email: ADMIN, why: "deals with", part: "politicians/correspondence" },
        ],
      ],
    ]);
    expect((await stripsOf({ kinds: [kind] }, KIM)).map((strip) => strip.yours)).toEqual([false]);
    // Asking not to be emailed about Correspondence, or anything else, leaves it theirs on the page.
    await notEmailed(ADMIN);
    await addRow("not_emailed", { email: JO, part: "outreach/press" });
    expect(await told()).toEqual([JO]);
    expect((await stripsOf({ kinds: [kind] }, ADMIN)).map((strip) => strip.yours)).toEqual([true]);
    // Once nobody's to be emailed, nothing is sent, and nothing waits to be.
    await notEmailed(JO);
    expect(await told()).toEqual([]);
    expect(await query("SELECT 1 FROM notification_sends WHERE sent_at IS NULL")).toEqual([]);
  });

  it("links to the staff pages of the organisation whose staff member's action opened it", async () => {
    // Opened in a Server Action, here at March to Freeze AI's address.
    onLiveSiteAt(ALLIANCE_ORGANISATION);
    const sent = await notifications();
    const errors = defineKind({
      kind: "error-seen",
      look: async () => "found",
      words: () => ({ title: "Error", detail: "", action: "See", href: staffHref.errors }),
      sweep: async () => undefined,
    });
    await notify(errors, { nothing: true }, {});
    expect(sent).toHaveLength(1);
    expect(sent[0].TextBody).toContain(`See: ${ALLIANCE_ORIGIN}${staffHref.errors}`);
    expect(sent[0].TextBody).toContain(`${ALLIANCE_ORIGIN}${staffHref.me}#notifications`);
  });

  it("is theirs only who can open its part, and a Gmail's only its owner's", async () => {
    const sent = await notifications();
    for (const email of [SAM, KIM]) await addStaff(email);
    // Kim is on All for Errors, as only a hand in the database could put them, but can't open it.
    await addRow("deals_with", { email: KIM, part: "admin/errors" });
    const errors = defineKind({
      kind: "error-seen",
      look: async () => "found",
      words: () => ({ title: "Error", detail: "", action: "See", href: staffHref.errors }),
      sweep: async () => undefined,
    });
    await notify(errors, { nothing: true }, {});
    const gmail = defineKind({ ...errors, kind: "gmail-disconnected" });
    // Nor anyone else's own page, so a Gmail's is Sam's alone, though the admin is on All for Errors.
    await notify(gmail, { gmailAccount: SAM }, {});
    expect(sent.map((email) => email.To)).toEqual([ADMIN, SAM]);
    expect((await stripsOf({ kinds: [errors] }, KIM)).map((strip) => [strip.yours, strip.people])).toEqual([
      [false, [{ email: ADMIN, why: "deals with", part: "admin/errors" }]],
    ]);
    expect((await stripsOf({ kinds: [gmail] }, SAM)).map((strip) => strip.people)).toEqual([
      [{ email: SAM, why: null, part: "me" }],
    ]);
  });

  it("emails a watcher who asked not to be emailed about its part nothing, though it's theirs", async () => {
    const sent = await notifications();
    await addStaff(SAM);
    const mp = await addTestMp();
    await watch({ mailing: await mailingTo(mp, "scheduled") }, SAM, "created");
    await addRow("not_emailed", { email: SAM, part: "politicians/addresses-to-fix" });
    await block();
    await notifyIfPoliticianBlocked(ADDRESS);
    expect(sent.map((email) => email.To)).toEqual([ADMIN]);
    expect((await stripsOf({ kinds: [addressBlocked] }, SAM)).map((strip) => strip.yours)).toEqual([true]);
  });

  it("goes to those on All for Addresses to fix for a blocked address, whatever letters are held for it", async () => {
    const sent = await notifications();
    // The admin isn't on All for it, Jo is on All for Campaigns, and Sam for Addresses to fix.
    await query("DELETE FROM deals_with WHERE email = $1 AND part = 'politicians/addresses-to-fix'", [ADMIN]);
    await addStaff(JO, ALL_BUT_ADMIN);
    await addStaff(SAM);
    await addRows(
      "deals_with",
      { email: JO, part: "supporters/campaigns" },
      { email: SAM, part: "politicians/addresses-to-fix" },
    );
    const mp = await addTestMp();
    await block();
    await addTestLetter({ politicianId: mp, status: "queued", campaign: "regulate-letter-pm" });
    await notifyAfresh(addressBlocked, { blockedAddress: ADDRESS }, {});
    const [strip] = await stripsOf({ kinds: [addressBlocked] }, JO);
    expect([sent.map((email) => email.To), strip.people.map(({ email }) => email)]).toEqual([[SAM], [SAM]]);
  });

  it("shows a strip as theirs who watch what it's about, before others'", async () => {
    await notifications();
    await addStaff(SAM);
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
    await notify(kind, { mailing: other }, { replies: 2 });
    await notify(kind, { mailing: watched }, { replies: 1 });
    expect((await stripsOf({ kinds: [kind] }, SAM)).map((strip) => [strip.title, strip.yours, strip.count])).toEqual([
      [`Mailing ${watched}`, true, 1],
      [`Mailing ${other}`, false, 2],
    ]);
    // Each says what it's about, and whether Sam watches it, for Watch or Stop watching beside those it's for.
    expect((await stripsOf({ kinds: [kind] }, SAM)).map((strip) => strip.watch)).toEqual([
      { about: { mailing: watched }, watching: true },
      { about: { mailing: other }, watching: false },
    ]);
    // So does one about a campaign; one about neither, as a template's broadcasts, says nothing.
    const campaigns = defineKind({
      kind: "campaign-replies",
      look: async ({ campaignSlug }) => campaignSlug,
      words: (slug) => ({ title: `Campaign ${slug}`, detail: "", action: "", href: "" }),
      sweep: async () => undefined,
    });
    await notify(campaigns, { campaign: "regulate-letter-pm" }, { replies: 1 });
    expect((await stripsOf({ kinds: [campaigns] }, SAM)).map((strip) => strip.watch)).toEqual([
      { about: { campaign: "regulate-letter-pm" }, watching: false },
    ]);
  });

  it("is for the watchers of the broadcasts on a template it's about", async () => {
    const sent = await notifications();
    // Broadcasts are for those with the supporters permission: Kim hasn't it, so it isn't theirs, though they watch.
    // Alex, kept as an admin alone, has it, as admin brings every permission.
    for (const email of [JO, SAM]) await addStaff(email, ALL_BUT_ADMIN);
    await addStaff(KIM);
    await addStaff(ALEX);
    await query(
      "UPDATE staff_permissions SET permissions = '{admin,outreach,politicians,supporters}' WHERE email = $1",
      [ALEX],
    );
    const template = await addTemplate("event_invite");
    const { id: text } = await addRow("mailings", {
      provider: "whatsapp",
      title: "Invite",
      channel: "text",
      filter: {},
      body: {},
      created_by: SAM,
      template_id: template,
      topic: "events",
    });
    await watch({ mailing: text }, SAM, "created");
    await watch({ mailing: text }, KIM, "pressed watch");
    await watch({ mailing: text }, ALEX, "pressed watch");
    const kind = defineKind({
      kind: "template-approved",
      look: async ({ templateId }) => templateId,
      words: (id) => ({
        title: `Template ${id}`,
        detail: "Approved",
        action: "See",
        href: staffHref.broadcasts,
      }),
      sweep: async () => undefined,
    });
    await notify(kind, { template }, {});
    expect(sent.map((email) => [email.Subject, email.To])).toEqual([
      [`Template ${template}`, toStaff(ADMIN, ALEX, SAM)],
    ]);
    expect((await stripsOf({ kinds: [kind] }, SAM)).map((strip) => strip.people)).toEqual([
      [
        { email: SAM, why: "created", part: "supporters/broadcasts" },
        { email: ALEX, why: "pressed watch", part: "supporters/broadcasts" },
        { email: ADMIN, why: "deals with", part: "supporters/broadcasts" },
      ],
    ]);
    expect(await waitingByPart(JO)).toEqual({ "supporters/broadcasts": { yours: 0, others: 1 } });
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
        href: staffHref.errors,
      }),
      sweep: async () => undefined,
    });
    const facts = async () => (await query<{ facts: object }>("SELECT facts FROM notifications"))[0].facts;
    await notify(kind, { error: 7 }, { happenings: 1 }, { quiet: true });
    expect(sent).toEqual([]);
    expect(await sends()).toEqual([]);
    await notify(kind, { error: 7 }, { happenings: 5 }, { quiet: true });
    expect(await facts()).toEqual({ happenings: 1 });
    // Not quiet: the new facts, and with `again`, an email though it was open.
    await notify(kind, { error: 7 }, { happenings: 2 });
    expect(sent).toEqual([]);
    await notify(kind, { error: 7 }, { happenings: 3 }, { again: true });
    await notify(kind, { error: 7 }, { happenings: 4 }, { again: true });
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
    await notifyAfresh(kind, { nothing: true }, { alert: { field: "first", value: {} } });
    await notifyAfresh(kind, { nothing: true }, { alert: { field: "second", value: {} } });
    expect(sent.map((email) => email.Subject)).toEqual(["first", "second"]);
    expect(
      await query("SELECT facts->'alert'->>'field' AS field, ended_how AS how FROM notifications ORDER BY id"),
    ).toEqual([
      { field: "first", how: "done" },
      { field: "second", how: null },
    ]);
    // Still found, the sweep leaves it; once not, it ends it.
    await sweepNotifications([kind]);
    expect(await query("SELECT 1 FROM notifications WHERE ended_at IS NULL")).toHaveLength(1);
    await query("UPDATE notifications SET facts = '{}'");
    await sweepNotifications([kind]);
    expect(await query("SELECT 1 FROM notifications WHERE ended_at IS NULL")).toEqual([]);
    // Ending one that isn't open changes nothing.
    await ended("whatsapp-alert", { nothing: true });
  });

  it("lists the emails a kind is about, after its extra lines and before how many more, in its email and on its strip, with no button", async () => {
    const sent = await notifications();
    const message = { words: "jane.smith@example.com: Hello.", account: "policy@pauseai.uk", gmailMessageId: "m1" };
    const kind = defineKind({
      kind: "unmatched-mail",
      look: async () => "found",
      words: () => ({ title: "Mail", detail: "Detail", extra: ["Extra"], messages: [message], more: "And 1 more." }),
      sweep: async () => undefined,
    });
    await notify(kind, { nothing: true }, { messages: 2 });
    expect(sent.map((email) => email.TextBody)).toEqual([
      footed(
        [
          "Detail",
          "",
          "Extra",
          "- jane.smith@example.com: Hello. https://mail.google.com/mail/?authuser=policy%40pauseai.uk#all/m1",
          "And 1 more.",
        ].join("\n"),
      ),
    ]);
    const [strip] = await stripsOf({ kinds: [kind] }, JO);
    expect(strip).toMatchObject({ messages: [message], more: "And 1 more." });
    expect(strip).not.toHaveProperty("href");
  });
});

/** A kind called `kind`, whose words and sweep the strips a page shows don't need. */
const kindCalled = <Name extends Parameters<typeof defineKind>[0]["kind"]>(kind: Name) =>
  defineKind({ kind, look: async () => null, words: () => null, sweep: async () => undefined });

describe("the strips a page shows", () => {
  it("are every kind whose strips show on a page, each named, and a type error with one missing or another page's", () => {
    const replies = kindCalled("mailing-replies");
    expect(stripsOnPage("politicians/mailings", [replies])).toEqual({ page: "politicians/mailings", kinds: [replies] });
    // @ts-expect-error -- Mailings shows its replies' strips, so it can't leave them out.
    stripsOnPage("politicians/mailings", []);
    // @ts-expect-error -- Campaigns' replies wait on Campaigns, not Mailings.
    stripsOnPage("politicians/mailings", [replies, kindCalled("campaign-replies")]);
    // @ts-expect-error -- The waiting room lists its own, so shows no strip of it.
    stripsOnPage("supporters/waiting-room", [kindCalled("waiting-room")]);
  });

  it("are, on a record's page, those about it of the kinds that show there too", () => {
    const waiting = kindCalled("conference-waiting");
    expect(stripsOnRecord({ conference: 7 }, [waiting])).toEqual({ kinds: [waiting], about: { conference: 7 } });
    // @ts-expect-error -- A mailing's replies show on Mailings only.
    stripsOnRecord({ mailing: 7 }, [kindCalled("mailing-replies")]);
  });
});
