import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { campaignBySlug, campaigns, copy, signedControlAiLetter, SOBEL_BILL_CAMPAIGN } from "./email-your-mp";
import { CODE_CAMPAIGNS, FIRST_CAMPAIGN_SLUG } from "./campaigns";

describe("Email your MP campaigns", () => {
  it("have unique slugs that work in a URL", () => {
    const slugs = campaigns.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9-]+$/);
  });

  it("start with the one plain /campaigns redirects to", () => {
    expect(campaigns[0].slug).toBe(FIRST_CAMPAIGN_SLUG);
  });

  it("are each named in campaigns.ts, in the same order", () => {
    expect(campaigns.map(({ slug }) => slug)).toEqual(CODE_CAMPAIGNS);
  });

  it("end with one nobody has done, so there's always one to move on to", () => {
    expect(campaigns.at(-1)!.movedOn).toBeNull();
  });

  it("attach PDFs that exist, with thumbnails", () => {
    for (const { file, thumbnail } of campaigns.flatMap((c) => c.attachments)) {
      expect(existsSync(join(process.cwd(), "public/pauseai-uk/pdfs", file)), file).toBe(true);
      expect(existsSync(join(process.cwd(), "public/pauseai-uk/pdfs", thumbnail)), thumbnail).toBe(true);
    }
  });

  it("puts the MP's details into the form's messages", () => {
    expect(copy.lookup.mpOf("Hackney North")).toContain("Hackney North");
    expect(copy.sent.body("Jane MP")).toContain("Jane MP");
    expect(copy.forwardedReply.toSender("Jane MP")).toContain("Jane MP");
    expect(copy.forwardedReply.toInbox("Jane MP", "Jane Smith")).toContain("Jane MP");
    expect(copy.forwardedReply.followUp("Jane Smith", "Jane MP")).toContain("Jane Smith");
  });
});

describe("signedControlAiLetter", () => {
  it("is the bill's signed status, and nothing else", () => {
    expect(signedControlAiLetter({ "controlai-letter": "signed" })).toBe(true);
    expect(signedControlAiLetter({ "frontier-ai-letter": "signed" })).toBe(false);
    expect(signedControlAiLetter({})).toBe(false);
  });

  it("goes with the bill's campaign, which is one in the code", () => {
    expect(campaignBySlug(SOBEL_BILL_CAMPAIGN)).toBeDefined();
  });
});
