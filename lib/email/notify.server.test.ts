import { afterEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { NOTIFICATIONS, notifications, toNotifications } from "@/tests/notifications";
import { addTestLetter, addTestMp, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { query } from "@/lib/server/db.server";
import { watch } from "./watchers.server";
import { addressBlocked, notifyIfPoliticianBlocked } from "./address-notifications.server";
import { defineKind, notify, stripsOf, sweepNotifications, waitingByPage } from "./notify.server";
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

  it("opens one for a blocked politician's address, emailed once to the inbox, copied to whoever watches a mailing or campaign with a letter held for it", async () => {
    const sent = notifications();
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
        To: toNotifications(),
        Cc: `${JO}, ${SAM}`,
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
      { recipient: JO, sent: true },
      { recipient: NOTIFICATIONS, sent: true },
      { recipient: SAM, sent: true },
    ]);
    // It waits on Addresses to fix: theirs who watch, and others' for the rest.
    expect(await waitingByPage(JO)).toEqual({ mpEmails: { yours: 1, others: 0 } });
    expect(await waitingByPage(KIM)).toEqual({ mpEmails: { yours: 0, others: 1 } });
    // Its strip: Sam's and Jo's, each by why they watch, and someone else's for Kim.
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
    ]);
    expect((await stripsOf([addressBlocked], KIM)).map((one) => one.yours)).toEqual([false]);
  });

  it("opens none for an address that isn't blocked, or isn't a politician's in office", async () => {
    const sent = notifications();
    await addTestMp();
    await notifyIfPoliticianBlocked(ADDRESS, undefined);
    await block("someone@example.org");
    await notifyIfPoliticianBlocked("someone@example.org", undefined);
    expect(sent).toEqual([]);
    expect(await query("SELECT 1 FROM notifications")).toEqual([]);
  });

  it("sends one that failed at the next sweep, and ends one no longer true, for everyone", async () => {
    const sent = notifications();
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
      { recipient: NOTIFICATIONS, sent: false },
      { recipient: NOTIFICATIONS, sent: true },
    ]);
    await sweepNotifications([addressBlocked], undefined);
    expect(sent.map((email) => email.Subject)).toEqual([
      emailCopy.addressBlocked.title("Other MP"),
      emailCopy.addressBlocked.title("Testy McTestface MP"),
    ]);
    expect(await sends()).toEqual([
      { recipient: NOTIFICATIONS, sent: true },
      { recipient: NOTIFICATIONS, sent: true },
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

  it("keeps one to send while there's no notification inbox to send it to", async () => {
    notifications();
    vi.stubEnv("NOTIFICATION_INBOX", "");
    await saveStaffAccount(SAM, [], "test");
    const mp = await addTestMp();
    await watch({ mailing: await mailingTo(mp, "scheduled") }, SAM, "created");
    await block();
    await notifyIfPoliticianBlocked(ADDRESS, undefined);
    expect(await sends()).toEqual([{ recipient: SAM, sent: false }]);
  });

  it("shows a strip as theirs who watch what it's about, before others'", async () => {
    notifications();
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
});
