import { existsSync } from "node:fs";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { createCampaign } from "@/lib/campaigns/made-campaigns.server";
import { setStatus } from "@/lib/politicians/records.server";
import { addTestPolitician, describeWithDatabase, useTestDatabase, withDatabaseDown } from "@/tests/database";
import { site } from "@/lib/content/pauseai-uk/site";
import { GET } from "./route";

const get = (search = "") => GET(new NextRequest(`https://pauseai.uk/api/signatories${search}`));

describeWithDatabase("GET /api/signatories", () => {
  useTestDatabase();

  it("returns who signed the letter to the Prime Minister, with a cache header", async () => {
    const id = await addTestPolitician();
    await setStatus(id, "frontier-ai-letter", { status: "signed", date: null, note: "" }, "jo@pauseai.uk");

    const res = await get();

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=3600, stale-while-revalidate=86400");
    expect(await res.json()).toEqual([
      {
        name: "Polly Placeholder",
        party: "Labour (Co-op)",
        constituency: "Cities of London and Westminster",
        house: "commons",
        memberId: null,
      },
    ]);
  });

  it("returns the letter to the Prime Minister for an empty campaign", async () => {
    const id = await addTestPolitician();
    await setStatus(id, "frontier-ai-letter", { status: "signed", date: null, note: "" }, "jo@pauseai.uk");
    expect((await (await get("?campaign=")).json()).map((s: { name: string }) => s.name)).toEqual([
      "Polly Placeholder",
    ]);
  });

  it("returns who signed the letter to Sir Demis, by its page's slug", async () => {
    const pm = await addTestPolitician({ name: "Alice Aardvark", airtableId: "recA", email: null });
    const demis = await addTestPolitician({
      name: "Baroness Badger",
      airtableId: "recB",
      house: "lords",
      constituency: null,
      email: null,
    });
    await setStatus(pm, "frontier-ai-letter", { status: "signed", date: null, note: "" }, "jo@pauseai.uk");
    await setStatus(demis, "deepmind-letter", { status: "signed", date: null, note: "" }, "jo@pauseai.uk");

    const res = await get("?campaign=dear-sir-demis-2025");

    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=3600, stale-while-revalidate=86400");
    expect((await res.json()).map((s: { name: string }) => s.name)).toEqual(["Baroness Badger"]);
  });

  it("returns who signed the letter to the Prime Minister, by its slug", async () => {
    const id = await addTestPolitician();
    await setStatus(id, "frontier-ai-letter", { status: "signed", date: null, note: "" }, "jo@pauseai.uk");
    expect((await (await get("?campaign=regulate-letter-pm")).json()).map((s: { name: string }) => s.name)).toEqual([
      "Polly Placeholder",
    ]);
  });

  it("is not found for a slug that's no public letter's, such as a campaign staff are still preparing", async () => {
    const id = await addTestPolitician();
    await setStatus(id, "controlai-statement", { status: "signed", date: null, note: "" }, "jo@pauseai.uk");
    const made = { title: "Not out yet", ask: "controlai-statement" };
    expect(await createCampaign("not-out-yet", made, "jo@pauseai.uk")).toEqual({ saved: true });

    for (const slug of ["not-out-yet", "support-sobel-bill", "toString"]) {
      const res = await get(`?campaign=${slug}`);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Not found" });
    }
  });

  it("returns 500 when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await withDatabaseDown(() => get())).status).toBe(500);
    vi.restoreAllMocks();
  });
});

describe("the letter to Sir Demis's slug", () => {
  it("is its page's", () => {
    expect(existsSync("app/(sites)/pauseai-uk/(site)/campaigns/dear-sir-demis-2025/page.tsx")).toBe(true);
    expect(site.openLetterPath).toBe("/campaigns/dear-sir-demis-2025");
  });
});
