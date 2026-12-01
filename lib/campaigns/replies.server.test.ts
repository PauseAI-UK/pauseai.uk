import { expect, it } from "vitest";
import { addTestLetter, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { setStatus } from "@/lib/politicians/records.server";
import { campaignReplyWaiting, countLetterReplies, markCampaignReplyDone } from "./replies.server";

const SAM = "sam@pauseai.uk";

/** A reply on `letter`, `ago`, from the politician's office, from us, or from the supporter. */
async function reply(letter: number, ago: string, from: "office" | "us" | "supporter" = "office"): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO letter_replies (letter_id, account, from_address, at, from_us, from_supporter, blob_key, size)
     VALUES ($1, 'letters@pauseai.uk', 'office@parliament.uk', now() - $2::interval, $3, $4, gen_random_uuid(), 1)
     RETURNING id::int AS id`,
    [letter, ago, from === "us", from === "supporter"],
  );
  return id;
}

describeWithDatabase("a campaign's replies to check", () => {
  useTestDatabase();

  it("wait under the latest of the politician's, till Nothing to do, once, or an answer staff set to the ask", async () => {
    const amy = await addTestPolitician({ name: "Amy Able MP", airtableId: "recAmy" });
    const letter = await addTestLetter({ politicianId: amy });
    expect(await campaignReplyWaiting(letter)).toBeNull();
    const older = await reply(letter, "2 hours");
    const newer = await reply(letter, "1 hour");
    await reply(letter, "0 hours", "supporter");
    expect(await campaignReplyWaiting(letter)).toBe(newer);
    // Nothing to do on the newer deals with the older too; a second press doesn't.
    expect(await markCampaignReplyDone(newer, "Sam@PauseAI.uk")).toBe(true);
    expect(await markCampaignReplyDone(newer, SAM)).toBe(false);
    expect(await campaignReplyWaiting(letter)).toBeNull();
    expect(await query("SELECT id::int, dealt_by FROM letter_replies WHERE NOT from_supporter ORDER BY id")).toEqual([
      { id: older, dealt_by: null },
      { id: newer, dealt_by: SAM },
    ]);
    const later = await reply(letter, "0 hours");
    expect(await campaignReplyWaiting(letter)).toBe(later);
    await setStatus(amy, "frontier-ai-letter", { status: "other", date: null, note: "A template" }, SAM);
    await countLetterReplies();
    expect(await campaignReplyWaiting(letter)).toBeNull();
  });

  it("can't be marked on a mailing's letter, or for a message of ours", async () => {
    const amy = await addTestPolitician({ name: "Amy Able MP", airtableId: "recAmy" });
    const ours = await reply(await addTestLetter({ politicianId: amy }), "1 hour", "us");
    expect(await markCampaignReplyDone(ours, SAM)).toBe(false);
    const [{ id }] = await query<{ id: number }>(
      "INSERT INTO letters (kind, notable_person_id, status) VALUES ('pauseai', $1, 'sent') RETURNING id::int AS id",
      [amy],
    );
    expect(await markCampaignReplyDone(await reply(id, "1 hour"), SAM)).toBe(false);
  });
});
