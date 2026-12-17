import { expect, it } from "vitest";
import { IMPORT_JOBS } from "@/lib/import-runs";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { importRunsCopy, jobTitle } from "./import-runs-copy";

it("gives each job its own title, whichever organisation it runs for", () => {
  expect(jobTitle("tidy-logs", ALLIANCE_ORGANISATION)).toBe(importRunsCopy.jobTitles["tidy-logs"]);
  expect(jobTitle("import-luma", PAUSEAI_UK_ORGANISATION)).toBe(importRunsCopy.jobTitles["import-luma"]);
  for (const job of IMPORT_JOBS) expect(jobTitle(job, ALLIANCE_ORGANISATION)).not.toBe("");
});

it("names postal codes as the organisation's country does in their import's title, starting with a capital", () => {
  expect(jobTitle("import-postal-codes", ALLIANCE_ORGANISATION)).toBe("ZIP codes from GeoNames");
  expect(jobTitle("import-postal-codes", PAUSEAI_UK_ORGANISATION)).toBe("Postcodes from GeoNames");
});
