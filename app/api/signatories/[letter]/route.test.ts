import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createCampaign } from "@/lib/campaigns/made-campaigns.server";
import { site } from "@/lib/content/pauseai-uk/site";
import { setStatus } from "@/lib/politicians/records.server";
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

  it("is not found for a slug that's no public letter's, such as a campaign staff are still preparing", async () => {
    const id = await addTestPolitician();
    await setStatus(id, "controlai-statement", { status: "signed", date: null, note: "" }, JO);
    const made = { title: "Not out yet", ask: "controlai-statement" };
    expect(await createCampaign("not-out-yet", made, JO)).toEqual({ saved: true });

    for (const slug of ["not-out-yet", "support-sobel-bill", "toString"]) {
      const res = await get(slug);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Not found" });
    }
  });
});

describe("the letter to Sir Demis's slug", () => {
  it("is its page's", () => {
    expect(existsSync("app/(sites)/pauseai-uk/(site)/campaigns/dear-sir-demis-2025/page.tsx")).toBe(true);
    expect(site.openLetterPath).toBe("/campaigns/dear-sir-demis-2025");
  });
});
