import { afterEach, expect, it, vi } from "vitest";
import { ADMIN, footed, notifications, toStaff } from "@/tests/notifications";
import { addRow, addTestLetter, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { sql } from "@/tests/build";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { stripsOf, sweepNotifications, waitingByPart } from "@/lib/email/notify.server";
import { watch } from "@/lib/email/watchers.server";
import { countMailingReplies } from "@/lib/mailings/reply-notifications.server";
import { query } from "@/lib/server/db.server";
import { campaignReplies, countCampaignReplies } from "./reply-notifications.server";
import { campaignsCopy } from "./copy";

const JO = "jo@pauseai.uk";
const words = campaignsCopy.replyNotification;

afterEach(() => vi.unstubAllEnvs());

/** A letter in campaign `campaign` to a politician of its own. */
async function letterIn(campaign: string, name: string): Promise<number> {
  const politician = await addTestPolitician({ name, airtableId: `rec${name.replaceAll(" ", "")}`, email: null });
  return addTestLetter({ politicianId: politician, campaign });
}

/** A reply on `letter`, `ago`, from the politician's office or from us. */
const reply = (letter: number, key: string, ago: string, fromUs = false) =>
  addRow("letter_replies", {
    letter_id: letter,
    from_address: "office@parliament.uk",
    at: sql(`now() - interval '${ago}'`),
    from_us: fromUs,
    blob_key: key,
    size: 1,
  });

/** Each open notification of replies: its campaign, and how many. */
const open = () =>
  query<{ campaign: string; replies: number }>(
    `SELECT campaign_slug AS campaign, (facts->>'replies')::int AS replies FROM notifications
     WHERE ended_at IS NULL ORDER BY campaign_slug`,
  );

describeWithDatabase("campaign replies", () => {
  useTestDatabase();

  it("opens one for each campaign with replies waiting, emailed once to its watchers and those on All for campaigns, counting them, and ends it when none wait", async () => {
    const sent = await notifications();
    // Campaigns needs the supporters permission, so Jo has it.
    await saveStaffAccount(JO, ["supporters"], "test");
    await watch({ campaign: "regulate-letter-pm" }, JO, "pressed watch");
    const regulate = await letterIn("regulate-letter-pm", "Amy Able MP");
    const sobel = await letterIn("support-sobel-bill", "Bob Bell MP");
    // One we answered waits no more.
    await reply(regulate, "r1", "3 hours");
    await reply(regulate, "r2", "2 hours", true);
    await countCampaignReplies(undefined);
    expect(await open()).toEqual([]);
    await reply(regulate, "r3", "1 hour");
    await reply(sobel, "s1", "2 hours");
    await countCampaignReplies(undefined);
    expect(await open()).toEqual([
      { campaign: "regulate-letter-pm", replies: 1 },
      { campaign: "support-sobel-bill", replies: 1 },
    ]);
    expect(sent).toEqual([
      expect.objectContaining({
        To: toStaff(ADMIN, JO),
        Subject: `${words.title("Regulate AI developers now")} (1)`,
        TextBody: footed(
          `${words.detail}\n\n${words.action}: https://pauseai.uk/staff/supporters/campaigns/regulate-letter-pm?tab=look`,
        ),
      }),
      // Nobody watches the other, so it goes to the admin alone, on All for campaigns.
      expect.objectContaining({ To: ADMIN }),
    ]);
    // A second reply on the same letter is still one letter to check, as its tab counts; another letter makes two,
    // with no second email. The sidebar counts each letter.
    await reply(sobel, "s2", "1 hour");
    await countCampaignReplies(undefined);
    expect(await open()).toEqual([
      { campaign: "regulate-letter-pm", replies: 1 },
      { campaign: "support-sobel-bill", replies: 1 },
    ]);
    await reply(await letterIn("support-sobel-bill", "Cat Cole MP"), "c1", "1 hour");
    await countCampaignReplies(undefined);
    expect(await open()).toEqual([
      { campaign: "regulate-letter-pm", replies: 1 },
      { campaign: "support-sobel-bill", replies: 2 },
    ]);
    expect(sent).toHaveLength(2);
    expect(await waitingByPart(JO)).toEqual({ "supporters/campaigns": { yours: 1, others: 2 } });
    // A strip each, Jo's first, leading to its replies to check.
    expect(
      (await stripsOf({ kinds: [campaignReplies] }, JO)).map((strip) => [
        strip.title,
        strip.count,
        strip.yours,
        strip.href,
      ]),
    ).toEqual([
      [words.title("Regulate AI developers now"), 1, true, "/staff/supporters/campaigns/regulate-letter-pm?tab=look"],
      [
        words.title("Support the Artificial Superintelligence Bill"),
        2,
        false,
        "/staff/supporters/campaigns/support-sobel-bill?tab=look",
      ],
    ]);
    // Counting a mailing's replies leaves a campaign's alone.
    await countMailingReplies(undefined);
    expect(await open()).toHaveLength(2);
    // Answering the regulation campaign's ends it, at the sweep.
    await reply(regulate, "r4", "0 hours", true);
    await sweepNotifications([campaignReplies], undefined);
    expect(await open()).toEqual([{ campaign: "support-sobel-bill", replies: 2 }]);
  });
});
