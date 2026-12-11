import { describe, expect, it } from "vitest";
import { CONTROLAI_LETTER_ASK } from "@/lib/asks/asks";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { campaignBySlug } from "@/lib/content/pauseai-uk/email-your-mp";
import { campaignForAsk } from "@/lib/content/pauseai-uk/campaigns";
import { normalisePostcode } from "@/lib/postcodes";
import { TEST_MPS } from "./test-mps";

describe("test MPs", () => {
  it("have distinct, normalised postcodes, and statuses for the asks of real campaigns", () => {
    const postcodes = TEST_MPS.map((mp) => mp.postcode);
    expect(new Set(postcodes).size).toBe(postcodes.length);
    for (const mp of TEST_MPS) {
      expect(normalisePostcode(mp.postcode)).toBe(mp.postcode);
      for (const [ask, status] of Object.entries(mp.statuses)) {
        // ControlAI's letter is no campaign's ask, but the bill's letter thanks an MP who signed it.
        expect(ask === CONTROLAI_LETTER_ASK ? "signed" : campaignBySlug(campaignForAsk(ask)?.slug ?? "")?.done).toBe(
          status,
        );
        expect(copy.lookup.testMpAsks[ask]).toBeDefined();
      }
    }
  });
});
