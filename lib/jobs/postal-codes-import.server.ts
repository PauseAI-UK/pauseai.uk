import "server-only";
import { alertStaffOfRun } from "@/lib/email/job-notifications.server";
import type { PostalCodesResult } from "@/lib/import-run-types";
import { transaction } from "@/lib/server/db.server";
import { asRun } from "@/lib/server/import-runs.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { geonamesPostalCodes } from "@/lib/server/outside-services/geonames.server";
import { readPostalCodes } from "@/lib/supporters/postal-codes";
import { storePostalCodes } from "@/lib/supporters/postal-codes.server";

// Loads the list of the organisation's country's postal codes from GeoNames
// (lib/server/outside-services/geonames.server.ts) into its
// postcode_places, monthly (/api/cron/import-postal-codes) or when staff
// ask: each new code added, and each whose place or position has changed
// updated. For an organisation whose forms check a postal code against the
// list (lib/supporters/postal-codes.server.ts), as the March for an AI
// Treaty's does a ZIP code. An organisation in the UK doesn't run it, as a
// postcode is looked up at postcodes.io when someone gives it.

const JOB = "import-postal-codes";

/** Reads GeoNames' file for the organisation's country and writes its codes into the list. Keeps the result, or the failure, then throws it on. */
export async function importPostalCodes(startedBy: string): Promise<PostalCodesResult> {
  const { result } = await asRun(JOB, startedBy, alertStaffOfRun, async () => {
    const { country } = await currentOrganisation();
    const codes = readPostalCodes(await geonamesPostalCodes(country));
    // Every country has postal codes, so none means the file has changed shape.
    if (codes.length === 0) throw new Error("GeoNames' file has no postal codes: has it changed shape?");
    const { added, changed } = await transaction((db) => storePostalCodes(codes, db));
    const result: PostalCodesResult = { codes: codes.length, added, changed };
    return { status: added + changed > 0 ? "ok" : "unchanged", result } as const;
  });
  return result;
}
