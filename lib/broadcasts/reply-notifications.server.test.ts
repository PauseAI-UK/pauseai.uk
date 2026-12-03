import { afterEach, expect, it, vi } from "vitest";
import { ADMIN, footed, notifications, toStaff } from "@/tests/notifications";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { sweepNotifications, waitingByPage } from "@/lib/email/notify.server";
import { watch } from "@/lib/email/watchers.server";
import { query } from "@/lib/server/db.server";
import { broadcastReplies, countBroadcastReplies } from "./reply-notifications.server";
import { broadcastsCopy } from "./copy";

const JO = "jo@pauseai.uk";

afterEach(() => vi.unstubAllEnvs());

/** A broadcast called `title`, by email or text, with one copy sent, which Jo watches: its ID and the copy's. */
async function broadcast(title: string, channel = "email"): Promise<{ mailing: number; copy: number }> {
  const [{ mailing }] = await query<{ mailing: number }>(
    `INSERT INTO mailings (title, audience, channel, topic, filter, body, created_by, state)
     VALUES ($1, 'supporters', $2, 'newsletter', '{}', '{}', 'jo@pauseai.uk', 'draft') RETURNING id::int AS mailing`,
    [title, channel],
  );
  const [{ copy }] = await query<{ copy: number }>(
    "INSERT INTO broadcast_messages (mailing_id, status) VALUES ($1, 'sent') RETURNING id::int AS copy",
    [mailing],
  );
  await watch({ mailing }, JO, "created");
  return { mailing, copy };
}

/** A reply to `copy`, automatic or not, dealt with as `outcome` or waiting. */
const reply = (copy: number, gmail: string, automatic: boolean, outcome: string | null) =>
  query(
    `INSERT INTO broadcast_replies (message_id, received_at, from_address, subject, account, gmail_message_id,
       gmail_thread_id, blob_key, automatic, outcome, dealt_by, dealt_at)
     VALUES ($1, now(), 'jane@example.com', 'Re', 'hello@pauseai.uk', $2, $2, 'k', $3, $4,
       CASE WHEN $4::text IS NULL THEN NULL ELSE 'jo@pauseai.uk' END, CASE WHEN $4::text IS NULL THEN NULL ELSE now() END)`,
    [copy, gmail, automatic, outcome],
  );

/** Each open notification of replies: its broadcast, and how many. */
const open = () =>
  query<{ mailing: number; replies: number }>(
    `SELECT mailing_id::int AS mailing, (facts->>'replies')::int AS replies FROM notifications
     WHERE ended_at IS NULL ORDER BY mailing_id`,
  );

describeWithDatabase("broadcast replies", () => {
  useTestDatabase();

  it("opens one for each broadcast with replies waiting, but for automatic ones and those dealt with, emailed once to its watchers and the admins, and ends it when none wait", async () => {
    const sent = await notifications();
    await saveStaffAccount(JO, ["supporters"], "test");
    const news = await broadcast("News");
    const march = await broadcast("March", "text");
    await reply(news.copy, "g1", true, null);
    await reply(news.copy, "g2", false, "nothing");
    await countBroadcastReplies(undefined);
    expect(await open()).toEqual([]);
    await reply(news.copy, "g3", false, null);
    // Two replies from one person are one person to check, as the broadcast's tab counts them; someone else is another.
    await reply(march.copy, "g4", false, null);
    await reply(march.copy, "g5", false, null);
    const [{ other }] = await query<{ other: number }>(
      "INSERT INTO broadcast_messages (mailing_id, status) VALUES ($1, 'sent') RETURNING id::int AS other",
      [march.mailing],
    );
    await reply(other, "g6", false, null);
    await countBroadcastReplies(undefined);
    expect(await open()).toEqual([
      { mailing: news.mailing, replies: 1 },
      { mailing: march.mailing, replies: 2 },
    ]);
    const words = broadcastsCopy.notifications.repliesWaiting;
    expect(sent).toEqual([
      expect.objectContaining({
        To: toStaff(ADMIN, JO),
        Subject: `${words.title("News")} (1)`,
        TextBody: footed(
          `${words.detail("email")}\n\n${words.action}: https://pauseai.uk/staff/broadcasts/${news.mailing}?tab=look`,
        ),
      }),
      expect.objectContaining({ Subject: `${words.title("March")} (2)` }),
    ]);
    // Only a text's replies have WhatsApp's day to answer in.
    expect(sent[0].TextBody).not.toContain("WhatsApp");
    expect(sent[1].TextBody).toContain("WhatsApp");
    expect(await waitingByPage(JO)).toEqual({ broadcasts: { yours: 3, others: 0 } });
    // Dealing with News's ends it, at the sweep.
    await query(
      "UPDATE broadcast_replies SET outcome = 'nothing', dealt_by = $1, dealt_at = now() WHERE gmail_message_id = 'g3'",
      [JO],
    );
    await sweepNotifications([broadcastReplies], undefined);
    expect(await open()).toEqual([{ mailing: march.mailing, replies: 2 }]);
    expect(sent).toHaveLength(2);
  });
});
