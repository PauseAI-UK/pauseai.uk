import JSZip from "jszip";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { query } from "@/lib/server/db.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { importPostalCodes } from "./postal-codes-import.server";

const US = "https://download.geonames.org/export/zip/US.zip";

/** The import run as Safe AI Alliance US's, whose country is the US. */
const run = () => inOrganisation(ALLIANCE_ORGANISATION, () => importPostalCodes("jo@pauseai.uk"));

/** What the import log and the list hold, as Safe AI Alliance US sees them. */
const kept = () =>
  inOrganisation(ALLIANCE_ORGANISATION, async () => ({
    runs: await query("SELECT job, status, started_by AS by FROM import_runs ORDER BY id"),
    codes: (await query<{ code: string }>("SELECT postcode AS code FROM postcode_places ORDER BY 1")).map(
      (row) => row.code,
    ),
  }));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describeWithDatabase("the import of postal codes", () => {
  useTestDatabase();

  it("loads the organisation's country's codes into its list, and says how many were new", async () => {
    expect(await run()).toEqual({ codes: 8, added: 8, changed: 0 });
    expect(await kept()).toEqual({
      runs: [{ job: "import-postal-codes", status: "ok", by: "jo@pauseai.uk" }],
      codes: ["09001", "10001", "94102", "94103", "94110", "94612", "95816", "97204"],
    });
    // PauseAI UK's list has none of them.
    expect(await query("SELECT 1 FROM postcode_places")).toEqual([]);
  });

  it("says nothing changed when the list is as GeoNames has it", async () => {
    await run();
    expect(await run()).toEqual({ codes: 8, added: 0, changed: 0 });
    expect((await kept()).runs.map((each) => each.status)).toEqual(["ok", "unchanged"]);
  });

  it("fails, keeping the run and the list as it was, when the file has no postal codes", async () => {
    await run();
    const empty = await new JSZip().file("US.txt", "Not the file it was").generateAsync({ type: "arraybuffer" });
    server.use(http.get(US, () => new HttpResponse(empty)));
    await expect(run()).rejects.toThrow("has no postal codes");
    const after = await kept();
    expect(after.runs.map((each) => each.status)).toEqual(["ok", "failed"]);
    expect(after.codes).toHaveLength(8);
  });
});
