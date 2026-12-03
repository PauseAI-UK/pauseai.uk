import { describe, expect, it } from "vitest";
import { CODE_PAGES, isCampaignSlug } from "./campaign-slug";

describe("a new campaign's slug", () => {
  it("is a slug no page in the code has", () => {
    expect(isCampaignSlug("stop-the-race")).toBe(true);
    expect(isCampaignSlug("Stop the race")).toBe(false);
    expect(CODE_PAGES).toEqual(expect.arrayContaining(["regulate-letter-pm", "briefings", "new"]));
    for (const slug of CODE_PAGES) expect(isCampaignSlug(slug)).toBe(false);
  });
});
