import "server-only";
import { normalisePostcode } from "@/lib/postcodes";
import type { Place } from "@/lib/site-events";
import { officialConstituency } from "./constituencies";
import { TEST_MPS } from "./test-mps";
import { findMpInOffice, findTestMp, type FoundMp } from "./records.server";
import { constituencyForPostcode } from "@/lib/server/outside-services/postcodes.server";
import { problem } from "@/lib/server/problems.server";
import { politicianProblems } from "./copy";

export type FindMpResult =
  | { ok: true; mp: FoundMp; place?: Place }
  | { ok: false; reason: "not-found" | "no-constituency" | "no-mp" | "failed" };

/**
 * The MP for a postcode, from the politicians table. A test MP's postcode
 * finds them (lib/politicians/test-mps.ts). Recipients must be in that table: the server looks the MP up again
 * from the sender's postcode, and never takes an address from the form.
 * With where the postcode is, when known.
 */
export async function findMp(postcode: string): Promise<FindMpResult> {
  try {
    const test = TEST_MPS.find((mp) => mp.postcode === normalisePostcode(postcode));
    if (test) {
      const mp = await findTestMp(test.postcode);
      return mp ? { ok: true, mp, place: test.place } : { ok: false, reason: "no-mp" };
    }
    const found = await constituencyForPostcode(postcode.trim());
    if (!found.ok) return found;
    const mp = await findMpInOffice(officialConstituency(found.constituency));
    return mp ? { ok: true, mp, ...(found.place && { place: found.place }) } : { ok: false, reason: "no-mp" };
  } catch (error) {
    problem(politicianProblems.mpLookupFailed(), error);
    return { ok: false, reason: "failed" };
  }
}
