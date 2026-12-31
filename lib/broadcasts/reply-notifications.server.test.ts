import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { firstProvider, type Channel } from "@/lib/providers";
import { afterEach, expect, it, vi } from "vitest";
import { ADMIN, footed, notifications, toStaff } from "@/tests/notifications";
import { addRow, addStaff, ALL_BUT_ADMIN, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { sql } from "@/tests/build";
import { sweepNotifications } from "@/lib/email/notify.server";
import { waitingByPart } from "@/lib/notifications/records.server";
import { watch } from "@/lib/notifications/watchers.server";
import { query } from "@/lib/server/db.server";
import { broadcastReplies, countBroadcastReplies } from "./reply-notifications.server";
import { broadcastsCopy } from "./copy";

const JO = "jo@pauseai.uk";

afterEach(() => vi.unstubAllEnvs());

/** A broadcast called `title`, by email or text, with one copy sent, which Jo watches: its ID and the copy's. */
async function broadcast(title: string, channel: Channel = "email"): Promise<{ mailing: number; copy: number }> {
  const { id: mailing } = await addRow("mailings", {
    provider: firstProvider(PAUSEAI_UK_ORGANISATION, channel)!,
    title,
    channel,
    topic: "newsletter",
    filter: {},
    body: {},
    created_by: "jo@pauseai.uk",
  });
  const { id: copy } = await addRow("broadcast_messages", { mailing_id: mailing });
  await watch({ mailing }, JO, "created");
  return { mailing, copy };
}

/** A reply to `copy`, automatic or not, dealt with as `outcome` or waiting. */
const reply = (copy: number, gmail: string, automatic: boolean, outcome: string | null) =>
  addRow("broadcast_replies", {
    message_id: copy,
    received_at: sql("now()"),
    from_address: "jane@example.com",
    subject: "Re",
    account: "hello@pauseai.uk",
    gmail_message_id: gmail,
    gmail_thread_id: gmail,
    blob_key: "k",
    automatic,
    outcome,
    dealt_by: outcome === null ? null : "jo@pauseai.uk",
    dealt_at: outcome === null ? null : sql("now()"),
  });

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
    await addStaff(JO, ALL_BUT_ADMIN);
    const news = await broadcast("News");
    const march = await broadcast("March", "text");
    await reply(news.copy, "g1", true, null);
    await reply(news.copy, "g2", false, "nothing");
    await countBroadcastReplies();
    expect(await open()).toEqual([]);
    await reply(news.copy, "g3", false, null);
    // Two replies from one person are one person to check, as the broadcast's tab counts them; someone else is another.
    await reply(march.copy, "g4", false, null);
    await reply(march.copy, "g5", false, null);
    const { id: other } = await addRow("broadcast_messages", { mailing_id: march.mailing });
    await reply(other, "g6", false, null);
    await countBroadcastReplies();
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
          `${words.detail("email")}\n\n${words.action}: https://pauseai.uk/staff/supporters/broadcasts/${news.mailing}?tab=look`,
        ),
      }),
      expect.objectContaining({ Subject: `${words.title("March")} (2)` }),
    ]);
    // Only a text's replies have WhatsApp's day to answer in.
    expect(sent[0].TextBody).not.toContain("WhatsApp");
    expect(sent[1].TextBody).toContain("WhatsApp");
    expect(await waitingByPart(JO)).toEqual({ "supporters/broadcasts": { yours: 3, others: 0 } });
    // Dealing with News's ends it, at the sweep.
    await query(
      "UPDATE broadcast_replies SET outcome = 'nothing', dealt_by = $1, dealt_at = now() WHERE gmail_message_id = 'g3'",
      [JO],
    );
    await sweepNotifications([broadcastReplies]);
    expect(await open()).toEqual([{ mailing: march.mailing, replies: 2 }]);
    expect(sent).toHaveLength(2);
  });
});
