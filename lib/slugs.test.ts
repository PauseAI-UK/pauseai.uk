import { describe, expect, it } from "vitest";
import { isSlug, slugOf, suggestedSlug } from "./slugs";

describe("slugOf", () => {
  it("keeps the letters and numbers, in lower case, hyphens between", () => {
    expect(slugOf("PauseCon 2027")).toBe("pausecon-2027");
    expect(slugOf("  Café, AI & the 2027 Bill  ")).toBe("cafe-ai-the-2027-bill");
  });

  it("is empty for words with no letter or number", () => {
    expect(slugOf("?!")).toBe("");
  });
});

describe("isSlug", () => {
  it("is lower-case letters and numbers with single hyphens between", () => {
    expect(isSlug("pausecon-2027")).toBe(true);
    for (const slug of ["", "PauseCon", "pause--con", "-pause", "pause-", "pause con"])
      expect(isSlug(slug)).toBe(false);
  });
});

describe("suggestedSlug", () => {
  it("leaves out the small words", () => {
    expect(suggestedSlug("Legislate for liability for AI model severe harm")).toBe(
      "legislate-liability-ai-model-severe-harm",
    );
    expect(suggestedSlug("  Café, AI & the 2027 Bill  ")).toBe("cafe-ai-2027-bill");
  });

  it("stops at the last whole word that fits in 40 letters", () => {
    expect(suggestedSlug("Demand a giant pause button in every data centre across the land")).toBe(
      "demand-giant-pause-button-in-every-data",
    );
  });

  it("cuts a first word too long by itself", () => {
    expect(suggestedSlug(`${"a".repeat(50)} b`)).toBe("a".repeat(40));
  });

  it("keeps the small words when they're all there is, and is empty with no words", () => {
    expect(suggestedSlug("To the")).toBe("to-the");
    expect(suggestedSlug("?!")).toBe("");
  });
});
