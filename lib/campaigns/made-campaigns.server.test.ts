import { expect, it } from "vitest";
import { addRow, addTestLetter, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { campaignBySlug } from "@/lib/content/email-your-mp";
import { CAMPAIGN_NAMES } from "@/lib/content/campaigns";
import { query } from "@/lib/server/db.server";
import { watchersOf } from "@/lib/email/watchers.server";
import { campaignDraft, openDraft } from "./campaign-letters.server";
import { slugOf } from "@/lib/slugs";
import {
  campaignToEdit,
  createCampaign,
  deleteCampaign,
  editCampaign,
  madeCampaign,
  siteCampaign,
  siteCampaigns,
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
    const [row] = await query<{ created_by: string; made: boolean }>(
      "SELECT created_by, created_at IS NOT NULL AS made FROM campaigns WHERE slug = $1",
      [slug],
    );
    expect(row).toEqual({ created_by: JO, made: true });
    expect(await madeCampaign(slug)).toEqual({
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

  it("finds a campaign with a page on the site: in the code or made by staff, never pauseai.info's", async () => {
    await made("Stop");
    expect(await siteCampaign("regulate-letter-pm")).toBe(campaignBySlug("regulate-letter-pm"));
    expect(await siteCampaign("stop")).toMatchObject({ slug: "stop", title: "Stop" });
    expect(await siteCampaign("pauseai-info-liability")).toBeUndefined();
    expect(await madeCampaign("regulate-letter-pm")).toBeUndefined();
    expect(await siteCampaign("nope")).toBeUndefined();
  });

  it("lists every campaign with a page on the site: the code's in order, then those staff made by title", async () => {
    await made("Stop the race");
    await made("Back the pause");
    expect(await siteCampaigns()).toEqual([
      ...CAMPAIGN_NAMES.map(({ slug, title }) => ({ slug, title })),
      { slug: "back-the-pause", title: "Back the pause" },
      { slug: "stop-the-race", title: "Stop the race" },
    ]);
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
    expect(await madeCampaign(slug)).toEqual({ slug, title: "Stop the race", attachments: [] });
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
    expect(await madeCampaign(slug)).toBeUndefined();
    expect(await query("SELECT id FROM campaign_letters WHERE campaign = $1", [slug])).toEqual([]);
    expect(await logged("delete campaign")).toEqual([{ actor: JO, details: { slug, title: "Stop", ask: null } }]);
    expect(await deleteCampaign(slug, JO)).toEqual({ saved: false, reason: "gone" });
    const written = await made("Written");
    await letterFor(written);
    expect(await deleteCampaign(written, JO)).toEqual({ saved: false, reason: "in-use" });
    expect(await deleteCampaign("regulate-letter-pm", JO)).toEqual({ saved: false, reason: "gone" });
  });
});
