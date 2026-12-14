import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { setStatus } from "@/lib/politicians/records.server";
import { addTestPolitician, describeWithDatabase, useTestDatabase, withDatabaseDown } from "@/tests/database";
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
    expect(body).toContainEqual({
      name: "Clare Adamson",
      party: "",
      constituency: "",
      house: "scottish-parliament",
      memberId: null,
    });
  });
});

describe("GET /api/signatories with any other campaign", () => {
  it("is not found", async () => {
    const res = await get("?campaign=toString");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });
});
