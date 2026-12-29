import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { openDraft, publishCampaignDraft, saveCampaignDraft } from "@/lib/campaigns/campaign-letters.server";
import { createCampaign } from "@/lib/campaigns/made-campaigns.server";
import { site } from "@/lib/content/pauseai-uk/site";
import type { MailingDoc } from "@/lib/mailings/doc";
import { setStatus } from "@/lib/politicians/records.server";
import { query } from "@/lib/server/db.server";
import { addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { GET } from "./route";

const JO = "jo@pauseai.uk";
const get = (letter: string) =>
  GET(new Request(`https://pauseai.uk/api/signatories/${letter}`), { params: Promise.resolve({ letter }) });

describeWithDatabase("GET /api/signatories/[letter]", () => {
  useTestDatabase();

  it("returns who signed that letter alone, by its page's slug, with a cache header", async () => {
    const pm = await addTestPolitician({ name: "Alice Aardvark", airtableId: "recA", email: null });
    const demis = await addTestPolitician({
      name: "Baroness Badger",
      airtableId: "recB",
      house: "lords",
      constituency: null,
      email: null,
    });
    await setStatus(pm, "frontier-ai-letter", { status: "signed", date: null, note: "" }, JO);
    await setStatus(demis, "deepmind-letter", { status: "signed", date: null, note: "" }, JO);

    const toPm = await get("regulate-letter-pm");
    expect(toPm.headers.get("Cache-Control")).toBe("public, s-maxage=3600, stale-while-revalidate=86400");
    expect((await toPm.json()).map((s: { name: string }) => s.name)).toEqual(["Alice Aardvark"]);
    const toDemis = await get("dear-sir-demis-2025");
    expect((await toDemis.json()).map((s: { name: string }) => s.name)).toEqual(["Baroness Badger"]);
  });

  it("returns who signed a campaign staff made, once its letter is published", async () => {
    const id = await addTestPolitician();
    await setStatus(id, "controlai-statement", { status: "signed", date: null, note: "" }, JO);
    await createCampaign("new-letter", { title: "New letter", ask: "controlai-statement" }, JO);
    const draft = await openDraft("new-letter", JO, "Dear");
    const body: MailingDoc = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Please sign." }] }],
    };
    await saveCampaignDraft(draft.id, draft.version, { subject: "Please sign", body }, JO);
    // Staff are still preparing it, so who has signed isn't public.
    expect((await get("new-letter")).status).toBe(404);

    expect(await publishCampaignDraft(draft.id, draft.version + 1, JO)).toMatchObject({ saved: true });
    const res = await get("new-letter");
    expect((await res.json()).map((s: { name: string }) => s.name)).toEqual(["Polly Placeholder"]);
  });

  it("is not found for a launched campaign that asks nothing, one for an event, or a slug that's no letter's", async () => {
    const bill = "support-sobel-bill";
    for (const slug of ["toString", bill]) {
      const res = await get(slug);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Not found" });
    }
    await query("INSERT INTO asks (slug, title, kind, date) VALUES ('debate', 'The debate', 'event', '2027-01-20')");
    await query("UPDATE campaigns SET ask = 'debate' WHERE slug = $1", [bill]);
    expect((await get(bill)).status).toBe(404);
  });
});

describe("the letter to Sir Demis's slug", () => {
  it("is its page's", () => {
    expect(existsSync("app/(sites)/pauseai-uk/(site)/campaigns/dear-sir-demis-2025/page.tsx")).toBe(true);
    expect(site.openLetterPath).toBe("/campaigns/dear-sir-demis-2025");
  });
});
