import { EMPTY_MAILING_DOC } from "@/lib/mailings/doc";
import { expect, it } from "vitest";
import {
  addRow,
  addRows,
  addTestLetter,
  addTestPolitician,
  describeWithDatabase,
  useTestDatabase,
} from "@/tests/database";
import { sql } from "@/tests/build";
import { campaignVersions, getCampaignSummary, listCampaignSummaries } from "./campaigns.server";
import { query } from "@/lib/server/db.server";
import { createCampaign } from "./made-campaigns.server";
import { openDraft, saveCampaignDraft } from "./campaign-letters.server";

describeWithDatabase("campaigns", () => {
  useTestDatabase();

  it("counts each campaign's letters in each state, and who's answered its ask", async () => {
    const polly = await addTestPolitician();
    const dora = await addTestPolitician({ name: "Dora", email: "dora@parliament.uk", airtableId: "b" });
    const slug = "regulate-letter-pm";
    await addTestLetter({ politicianId: polly, campaign: slug, senderEmail: "a@example.com", createdAt: "2026-06-01" });
    await addTestLetter({
      politicianId: polly,
      campaign: slug,
      senderEmail: "A@example.com ",
      status: "bounced",
      createdAt: "2026-07-01",
    });
    await addTestLetter({
      politicianId: dora,
      campaign: slug,
      senderEmail: "b@example.com",
      repliedAt: "2026-08-01",
      createdAt: "2026-08-01",
    });
    await addRows(
      "ask_statuses",
      { notable_person_id: polly, ask: "frontier-ai-letter", ask_kind: "letter", status: "signed", updated_by: "test" },
      { notable_person_id: dora, ask: "frontier-ai-letter", ask_kind: "letter", status: "invited", updated_by: "test" },
    );
    const campaign = await getCampaignSummary(slug);
    // Polly answered, and her letter that bounced is in its own state; Dora replied, and staff marking her as asked
    // is no answer.
    expect(campaign).toMatchObject({
      letters: 3,
      states: { sent: 0, replied: 1, answered: 1, spam: 0, error: 0, unreached: 1, "not-sent": 0 },
      answered: 1,
      politicians: 2,
      supporters: 2,
      ask: "frontier-ai-letter",
      askKind: "letter",
    });
    expect(new Date(campaign!.firstAt!)).toEqual(new Date("2026-06-01"));
    expect(new Date(campaign!.lastAt!)).toEqual(new Date("2026-08-01"));
    expect(await getCampaignSummary("nope")).toBeUndefined();
    const all = await listCampaignSummaries();
    expect(all[0].slug).toBe(slug);
    expect(all.find((c) => c.slug === "support-sobel-bill")?.letters).toBe(0);
  });

  it("gives a site campaign the versions staff published, newest first, each with its letters, then those from before", async () => {
    const polly = await addTestPolitician();
    const [first] = await query<{ id: number }>(
      "SELECT id::int AS id FROM campaign_letters WHERE campaign = 'regulate-letter-pm'",
    );
    const { id: newer } = await addRow("campaign_letters", {
      campaign: "regulate-letter-pm",
      subject: "Newer",
      body: { type: "doc", content: [] },
      published_at: sql("now() + interval '1 minute'"),
      published_by: "jane@pauseai.uk",
    });
    // A draft isn't a version.
    await addRow("campaign_letters", {
      campaign: "regulate-letter-pm",
      subject: "Draft",
      body: { type: "doc", content: [] },
    });
    const letter = async (version: number | null) => {
      const id = await addTestLetter({ politicianId: polly, campaign: "regulate-letter-pm" });
      await query("UPDATE letters_from_supporters SET campaign_letter_id = $2 WHERE id = $1", [id, version]);
    };
    await letter(newer);
    await letter(first.id);
    await letter(first.id);
    await letter(null);
    const { versions } = await campaignVersions("regulate-letter-pm");
    expect(versions.map((v) => [v.key, v.letters, v.subject, v.by])).toEqual([
      [String(newer), 1, "Newer", "jane@pauseai.uk"],
      [String(first.id), 2, "Request to co-sign letter on frontier AI risks", null],
      ["before", 1, "", null],
    ]);
    expect(versions[1].body?.content[0]).toEqual({
      type: "paragraph",
      content: [
        { type: "text", text: "Dear " },
        { type: "field", attrs: { field: "salutation" } },
        { type: "text", text: "," },
      ],
    });
    expect(versions[2].body).toBeNull();
  });

  it("gives a site campaign with no letters from before versions none for them", async () => {
    const { versions } = await campaignVersions("support-sobel-bill");
    expect(versions.map((v) => [v.letters, v.from === null])).toEqual([[0, false]]);
  });

  it("gives an old campaign each version live when its letters were written, newest first, and how much was their own", async () => {
    const polly = await addTestPolitician();
    const slug = "pauseai-info-frontier-ai";
    const letter = async (createdAt: string, own: number | null) => {
      const id = await addTestLetter({ politicianId: polly, campaign: slug, createdAt });
      if (own !== null) {
        await query(
          "UPDATE letters_from_supporters SET draft = 'x', draft_approximate = false, own_words = $2 WHERE id = $1",
          [id, own],
        );
      }
    };
    await letter("2026-06-20T12:00:00Z", 0);
    await letter("2026-06-21T12:00:00Z", 0.05);
    await letter("2026-10-01T12:00:00Z", 0.3);
    await letter("2026-10-02T12:00:00Z", 0.9);
    await letter("2026-10-03T12:00:00Z", null);
    const { versions, changed } = await campaignVersions(slug);
    expect(versions.map((v) => [v.key, v.letters])).toEqual([
      ["1857068e", 3],
      ["77b82616", 2],
    ]);
    expect(changed).toBe(3);
    expect((await campaignVersions("no-such-campaign")).versions).toEqual([]);
  });

  it("gives a campaign staff made who made it, and the versions they published", async () => {
    const slug = "stop";
    await createCampaign(slug, { title: "Stop", ask: null }, "jo@pauseai.uk");
    expect(await getCampaignSummary(slug)).toMatchObject({ title: "Stop", createdBy: "jo@pauseai.uk", letters: 0 });
    expect((await getCampaignSummary("regulate-letter-pm"))!.createdBy).toBeNull();
    expect(await campaignVersions(slug)).toEqual({ versions: [], changed: 0 });
    const draft = await openDraft(slug, "jo@pauseai.uk", "Dear");
    await saveCampaignDraft(draft.id, 1, { subject: "Please", body: EMPTY_MAILING_DOC }, "jo@pauseai.uk");
    await query("UPDATE campaign_letters SET published_at = now(), published_by = 'jo@pauseai.uk' WHERE id = $1", [
      draft.id,
    ]);
    expect((await campaignVersions(slug)).versions).toMatchObject([{ subject: "Please", by: "jo@pauseai.uk" }]);
  });
});
