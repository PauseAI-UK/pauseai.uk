import { afterEach, expect, it, vi } from "vitest";
import { ADMIN, footed, notifications, toStaff } from "@/tests/notifications";
import { addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { stripsOf, sweepNotifications, waitingByPage } from "@/lib/email/notify.server";
import { watch } from "@/lib/email/watchers.server";
import { query } from "@/lib/server/db.server";
import { countMailingReplies, mailingReplies } from "./reply-notifications.server";
import { mailingsCopy } from "./copy";

const JO = "jo@pauseai.uk";

afterEach(() => vi.unstubAllEnvs());

/** A mailing called `title`, sent, with a letter to a politician of its own, which Jo watches. */
async function letterIn(title: string): Promise<{ mailing: number; letter: number }> {
  const politician = await addTestPolitician({ name: `${title} MP`, airtableId: `rec${title}`, email: null });
  const [{ id }] = await query<{ id: number }>(
    "INSERT INTO letters (kind, notable_person_id, status, sent_at) VALUES ('pauseai', $1, 'sent', now()) RETURNING id::int AS id",
    [politician],
  );
  const [{ mailing }] = await query<{ mailing: number }>(
    `INSERT INTO mailings (title, audience, channel, filter, created_by, state)
     VALUES ($1, 'politicians', 'email', '{}', 'jo@pauseai.uk', 'sent') RETURNING id::int AS mailing`,
    [title],
  );
  await query("INSERT INTO letters_from_pauseai (id, mailing_id) VALUES ($1, $2)", [id, mailing]);
  await watch({ mailing }, JO, "created");
  return { mailing, letter: id };
}

/** A reply on `letter`, `ago`, from the politician's office or from us. */
const reply = (letter: number, gmail: string, ago: string, fromUs = false) =>
  query(
    `INSERT INTO letter_replies (letter_id, account, gmail_message_id, gmail_thread_id, from_address, at, from_us,
       blob_key, size)
     VALUES ($1, 'policy@pauseai.uk', $2, 't', 'office@parliament.uk', now() - $3::interval, $4, $2, 1)`,
    [letter, gmail, ago, fromUs],
  );

/** Each open notification of replies: its mailing, and how many. */
const open = () =>
  query<{ mailing: number; replies: number }>(
    `SELECT mailing_id::int AS mailing, (facts->>'replies')::int AS replies FROM notifications
     WHERE ended_at IS NULL ORDER BY mailing_id`,
  );

describeWithDatabase("mailing replies", () => {
  useTestDatabase();

  it("opens one for each mailing with replies waiting, emailed once to its watchers and the admins, counting them, and ends it when none wait", async () => {
    const sent = await notifications();
    await saveStaffAccount(JO, [], "test");
    const edinburgh = await letterIn("Edinburgh");
    const debate = await letterIn("Debate");
    // One we answered waits no more.
    await reply(edinburgh.letter, "g1", "3 hours");
    await reply(edinburgh.letter, "g2", "2 hours", true);
    await countMailingReplies(undefined);
    expect(await open()).toEqual([]);
    await reply(edinburgh.letter, "g3", "1 hour");
    await reply(debate.letter, "g4", "2 hours");
    await countMailingReplies(undefined);
    expect(await open()).toEqual([
      { mailing: edinburgh.mailing, replies: 1 },
      { mailing: debate.mailing, replies: 1 },
    ]);
    const words = mailingsCopy.replyNotification;
    expect(sent).toEqual([
      expect.objectContaining({
        To: toStaff(ADMIN, JO),
        Subject: `${words.title("Edinburgh")} (1)`,
        TextBody: footed(
          `${words.detail}\n\n${words.action}: https://pauseai.uk/staff/mailings/${edinburgh.mailing}?tab=look`,
        ),
      }),
      expect.objectContaining({ Subject: `${words.title("Debate")} (1)` }),
    ]);
    // A second reply on the same letter is still one letter to check, as its tab counts; another letter makes two,
    // with no second email. The sidebar counts each letter.
    await reply(debate.letter, "g5", "1 hour");
    await countMailingReplies(undefined);
    expect(await open()).toEqual([
      { mailing: edinburgh.mailing, replies: 1 },
      { mailing: debate.mailing, replies: 1 },
    ]);
    const another = await addTestPolitician({ name: "Debate Two MP", airtableId: "recDebateTwo", email: null });
    const [{ id: second }] = await query<{ id: number }>(
      "INSERT INTO letters (kind, notable_person_id, status, sent_at) VALUES ('pauseai', $1, 'sent', now()) RETURNING id::int AS id",
      [another],
    );
    await query("INSERT INTO letters_from_pauseai (id, mailing_id) VALUES ($1, $2)", [second, debate.mailing]);
    await reply(second, "g7", "1 hour");
    await countMailingReplies(undefined);
    expect(await open()).toEqual([
      { mailing: edinburgh.mailing, replies: 1 },
      { mailing: debate.mailing, replies: 2 },
    ]);
    expect(sent).toHaveLength(2);
    expect(await waitingByPage(JO)).toEqual({ mailings: { yours: 3, others: 0 } });
    expect(await waitingByPage("sam@pauseai.uk")).toEqual({ mailings: { yours: 0, others: 3 } });
    // A strip each, Jo's, counting its replies, leading to its letters to look at.
    expect(
      (await stripsOf({ kinds: [mailingReplies] }, JO)).map((strip) => [
        strip.title,
        strip.count,
        strip.yours,
        strip.href,
      ]),
    ).toEqual([
      [words.title("Edinburgh"), 1, true, `/staff/mailings/${edinburgh.mailing}?tab=look`],
      [words.title("Debate"), 2, true, `/staff/mailings/${debate.mailing}?tab=look`],
    ]);
    // Answering Edinburgh's ends it, at the sweep.
    await reply(edinburgh.letter, "g6", "0 hours", true);
    await sweepNotifications([mailingReplies], undefined);
    expect(await open()).toEqual([{ mailing: debate.mailing, replies: 2 }]);
  });
});
