import { describe, expect, it } from "vitest";
import { campaignForAsk, campaignNamed, campaignPath } from "./campaigns";

describe("campaignNamed", () => {
  it("finds a campaign by its slug, and nothing for another", () => {
    expect(campaignNamed("support-sobel-bill")?.title).toBe("Support the Artificial Superintelligence Bill");
    expect(campaignNamed("no-such-campaign")).toBeUndefined();
  });
});

describe("campaignForAsk", () => {
  it("finds the campaign that makes an ask", () => {
    expect(campaignForAsk("frontier-ai-letter")?.slug).toBe("regulate-letter-pm");
    expect(campaignForAsk("controlai-letter")).toBeUndefined();
    expect(campaignForAsk("deepmind-letter")).toBeUndefined();
  });
});

describe("campaignPath", () => {
  it("is the campaign's page", () => {
    expect(campaignPath({ slug: "support-sobel-bill" })).toBe("/campaigns/support-sobel-bill");
  });
});
