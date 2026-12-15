import { describe, expect, it } from "vitest";
import { campaignPath } from "./campaigns";

describe("campaignPath", () => {
  it("is the campaign's page", () => {
    expect(campaignPath({ slug: "support-sobel-bill" })).toBe("/campaigns/support-sobel-bill");
  });
});
