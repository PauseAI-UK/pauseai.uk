import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { query } from "@/lib/server/db.server";
import { setStatus } from "@/lib/politicians/records.server";
import { addTestPolitician, describeWithDatabase, useTestDatabase, withDatabaseDown } from "@/tests/database";
import { GET } from "./route";

const get = (search = "") => GET(new NextRequest(`https://pauseai.uk/api/signatories${search}`));

describeWithDatabase("GET /api/signatories", () => {
  useTestDatabase();

  const sign = (id: number) =>
    setStatus(id, "frontier-ai-letter", { status: "signed", date: null, note: "" }, "jo@pauseai.uk");

  it("returns who signed the letter to the Prime Minister, with a cache header", async () => {
    await sign(await addTestPolitician());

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

  it("gives an MP or peer their Parliament member ID, and a devolved member none", async () => {
    const mp = await addTestPolitician({ name: "Alice Aardvark", airtableId: "recA", email: null });
    const peer = await addTestPolitician({ name: "Baroness Badger", airtableId: "recB", house: "lords", constituency: null, email: null });
    const msp = await addTestPolitician({ name: "Carol Crane", airtableId: "recC", house: "scottish-parliament", email: null });
    await query("UPDATE politicians SET official_id = id + 1000 WHERE id = ANY($1::bigint[])", [[mp, peer, msp]]);
    for (const id of [mp, peer, msp]) await sign(id);

    const res = await get("?campaign=regulate-letter-pm");

    expect((await res.json()).map((s: { name: string; memberId: number | null }) => [s.name, s.memberId])).toEqual([
      ["Alice Aardvark", mp + 1000],
      ["Baroness Badger", peer + 1000],
      ["Carol Crane", null],
    ]);
  });

  it("returns 500 when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await withDatabaseDown(() => get())).status).toBe(500);
    vi.restoreAllMocks();
  });
});

describe("GET /api/signatories?campaign=dear-sir-demis-2025", () => {
  it("returns the parliamentarians who signed the letter to Sir Demis, with their member IDs", async () => {
    const res = await get("?campaign=dear-sir-demis-2025");

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=3600, stale-while-revalidate=86400");
    const body = await res.json();
    expect(body).toHaveLength(63);
    expect(body).toContainEqual({
      name: "Baroness Kidron",
      party: "Crossbench",
      constituency: "",
      house: "lords",
      memberId: 4258,
    });
    expect(body).toContainEqual({ name: "Clare Adamson", party: "", constituency: "", house: "scottish-parliament", memberId: null });
  });
});

describe("GET /api/signatories with any other campaign", () => {
  it("is not found", async () => {
    const res = await get("?campaign=toString");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });
});
