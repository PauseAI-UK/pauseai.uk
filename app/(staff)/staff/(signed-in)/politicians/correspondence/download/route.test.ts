import { staffHref } from "@/lib/staff-links";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { addTestLetter, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { requestCookies } from "@/tests/next-headers";
import { downloadAs } from "@/tests/staff-download";
import { query } from "@/lib/server/db.server";
import { GET } from "./route";

vi.mock("next/headers", () => import("@/tests/next-headers"));

describeWithDatabase("GET /staff/politicians/correspondence/download", () => {
  useTestDatabase();
  beforeEach(() => {
    requestCookies.clear();
    vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
  });
  afterEach(() => vi.unstubAllEnvs());

  /** The rows a download gives, as JSON. */
  const download = async (search: string) =>
    (await (
      await downloadAs(GET, `https://pauseai.uk${staffHref.correspondenceDownload}?format=json&${search}`)
    ).json()) as Record<string, unknown>[];

  it("gives every email the filters find, past the first page, naming no supporter, each download logged", async () => {
    const mp = await addTestPolitician();
    for (let i = 0; i < 101; i++) {
      await addTestLetter({ politicianId: mp, senderEmail: `jane${i}@example.com`, sentAt: "2026-10-20T10:00:00Z" });
    }
    const rows = await download("from=supporter");
    expect(rows).toHaveLength(101);
    expect(rows[0].page).toMatch(/^https:\/\/pauseai\.uk\/staff\/supporters\/campaigns\/letters\/\d+$/);
    expect(JSON.stringify(rows)).not.toMatch(/jane|Sam Sender/);
    // A search by a supporter's address finds none of their letters.
    expect(await download("q=jane0%40example.com")).toEqual([]);
    expect(
      await query(
        "SELECT details->>'rows' AS rows, details->'filters' AS filters FROM audit_log WHERE action = 'download letters' ORDER BY id",
      ),
    ).toEqual([
      { rows: "101", filters: [expect.any(String)] },
      { rows: "0", filters: [expect.any(String)] },
    ]);
  });

  it("gives nothing for a format it hasn't", async () => {
    const response = await downloadAs(GET, `https://pauseai.uk${staffHref.correspondenceDownload}?format=vcf`);
    expect(response.status).toBe(404);
  });
});
