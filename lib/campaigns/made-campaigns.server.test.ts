import { expect, it } from "vitest";
import { addRow, addTestLetter, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { exampleCampaigns } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/campaigns.examples";
import { query } from "@/lib/server/db.server";
import { watchersOf } from "@/lib/notifications/watchers.server";
import { campaignDraft, openDraft } from "./campaign-letters.server";
import { slugOf } from "@/lib/slugs";
import {
  campaignToEdit,
  createCampaign,
  deleteCampaign,
  editCampaign,
  letterByStaff,
  siteCampaign,
  siteCampaignPath,
} from "./made-campaigns.server";

const JO = "jo@pauseai.uk";
/** Makes a campaign by Jo with `title` and `ask`, its slug the title's (slugOf): says the slug. */
async function made(title: string, ask: string | null = null) {
  const slug = slugOf(title);
  expect(await createCampaign(slug, { title, ask }, JO)).toEqual({ saved: true });
  return slug;
}
const logged = (action: string) =>
  query("SELECT actor, details FROM audit_log WHERE action = $1 ORDER BY id", [action]);

/** A letter a supporter wrote for campaign `slug`. */
async function letterFor(slug: string) {
  await addTestLetter({ politicianId: await addTestPolitician(), campaign: slug, senderEmail: "a@example.com" });
}

describeWithDatabase("campaigns staff make", () => {
  useTestDatabase();

  it("makes one with the slug staff gave, by whom and when, and logs it, its maker watching it", async () => {
    await addRow("staff_accounts", { email: JO });
    const slug = await made("Stop the race", "frontier-ai-letter");
    expect((await watchersOf({ campaign: slug })).map((watcher) => [watcher.email, watcher.why])).toEqual([
      [JO, "created"],
    ]);
    expect(slug).toBe("stop-the-race");
    const [row] = await query<{ kind: string; created_by: string; made: boolean }>(
      "SELECT kind, created_by, created_at IS NOT NULL AS made FROM campaigns WHERE slug = $1",
      [slug],
    );
    expect(row).toEqual({ kind: "staff", created_by: JO, made: true });
    expect(await siteCampaign(slug)).toEqual({
      slug,
      title: "Stop the race",
      ask: "frontier-ai-letter",
      attachments: [],
    });
    // Its letter is written as any campaign's is, from a draft opened on its page.
    expect(await campaignDraft(slug)).toBeUndefined();
    expect(await logged("add campaign")).toEqual([
      { actor: JO, details: { slug, title: "Stop the race", ask: "frontier-ai-letter" } },
    ]);
  });

  it("refuses a slug another campaign has, made by staff or not", async () => {
    await made("Stop");
    const again = { title: "Stop again", ask: null };
    expect(await createCampaign("stop", again, JO)).toEqual({ saved: false, reason: "slug-taken" });
    // pauseai.info's old campaigns have a row, and no code.
    expect(await createCampaign("pauseai-info-liability", again, JO)).toEqual({ saved: false, reason: "slug-taken" });
    expect(await siteCampaign("stop")).toMatchObject({ title: "Stop" });
    expect(await logged("add campaign")).toHaveLength(1);
  });

  it("finds a campaign with a page on the site, from its row and the code: in the code or made by staff, never pauseai.info's", async () => {
    await made("Stop");
    // The code's, as their rows and the code's words make them, in the code's order.
    expect(await siteCampaign("regulate-letter-pm")).toEqual(exampleCampaigns[0]);
    expect(await siteCampaign("support-sobel-bill")).toEqual(exampleCampaigns[1]);
    expect(await siteCampaign("stop")).toEqual({ slug: "stop", title: "Stop", attachments: [] });
    expect(await siteCampaign("pauseai-info-liability")).toBeUndefined();
    expect(await siteCampaign("nope")).toBeUndefined();
  });

  it("says whose letter staff write: the code's and their own, never pauseai.info's", async () => {
    await made("Stop");
    expect(await letterByStaff("regulate-letter-pm")).toBe(true);
    expect(await letterByStaff("stop")).toBe(true);
    expect(await letterByStaff("pauseai-info-liability")).toBe(false);
    expect(await letterByStaff("nope")).toBe(false);
  });

  it("holds each campaign's kind to who made it", async () => {
    const kinds = await query<{ slug: string; kind: string }>(
      "SELECT slug, kind FROM campaigns WHERE slug = ANY($1) ORDER BY slug",
      [["pauseai-info-liability", "regulate-letter-pm", "support-sobel-bill"]],
    );
    expect(kinds).toEqual([
      { slug: "pauseai-info-liability", kind: "pauseai-info" },
      { slug: "regulate-letter-pm", kind: "code" },
      { slug: "support-sobel-bill", kind: "code" },
    ]);
    await expect(
      query("INSERT INTO campaigns (slug, title, kind) VALUES ('no-maker', 'No maker', 'staff')"),
    ).rejects.toThrow(/campaigns_kind_made_check/);
    await expect(
      query(
        "INSERT INTO campaigns (slug, title, kind, created_by, created_at) VALUES ('made', 'Made', 'code', $1, now())",
        [JO],
      ),
    ).rejects.toThrow(/campaigns_kind_made_check/);
  });

  it("gives the address of a campaign's page, for one with a page on the site", async () => {
    await made("Stop");
    expect(await siteCampaignPath("stop")).toBe("/campaigns/stop");
    expect(await siteCampaignPath("nope")).toBeUndefined();
  });

  it("changes its title and ask, keeping its slug, and logs it; its ask is fixed once it has letters", async () => {
    const slug = await made("Stop", "frontier-ai-letter");
    expect(await campaignToEdit(slug)).toEqual({
      slug,
      title: "Stop",
      ask: "frontier-ai-letter",
      askFixed: false,
      deletable: true,
    });
    expect(await editCampaign(slug, { title: "Stop the race", ask: null }, JO)).toEqual({ saved: true });
    expect(await siteCampaign(slug)).toEqual({ slug, title: "Stop the race", attachments: [] });
    expect(await logged("edit campaign")).toEqual([
      { actor: JO, details: { slug, title: "Stop the race", ask: null } },
    ]);
    await letterFor(slug);
    expect(await campaignToEdit(slug)).toMatchObject({ askFixed: true, deletable: false });
    expect(await editCampaign(slug, { title: "Stop", ask: "frontier-ai-letter" }, JO)).toEqual({
      saved: false,
      reason: "ask-fixed",
    });
    // Its title still changes.
    expect(await editCampaign(slug, { title: "Stop it", ask: null }, JO)).toEqual({ saved: true });
    expect(await editCampaign("regulate-letter-pm", { title: "Mine", ask: null }, JO)).toEqual({
      saved: false,
      reason: "gone",
    });
    expect(await campaignToEdit("regulate-letter-pm")).toBeUndefined();
  });

  it("deletes one with no letters, and its letter's versions, and logs it; never one with letters, or the code's", async () => {
    const slug = await made("Stop");
    await openDraft(slug, JO, "Dear");
    expect(await deleteCampaign(slug, JO)).toEqual({ saved: true });
    expect(await siteCampaign(slug)).toBeUndefined();
    expect(await query("SELECT id FROM campaign_letters WHERE campaign = $1", [slug])).toEqual([]);
    expect(await logged("delete campaign")).toEqual([{ actor: JO, details: { slug, title: "Stop", ask: null } }]);
    expect(await deleteCampaign(slug, JO)).toEqual({ saved: false, reason: "gone" });
    const written = await made("Written");
    await letterFor(written);
    expect(await deleteCampaign(written, JO)).toEqual({ saved: false, reason: "in-use" });
    expect(await deleteCampaign("regulate-letter-pm", JO)).toEqual({ saved: false, reason: "gone" });
  });
});
