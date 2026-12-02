import { describe, expect, it } from "vitest";
import { slugOf } from "./slugs";

describe("slugOf", () => {
  it("keeps the letters and numbers, in lower case, hyphens between", () => {
    expect(slugOf("PauseCon 2027")).toBe("pausecon-2027");
    expect(slugOf("  Café, AI & the 2027 Bill  ")).toBe("cafe-ai-the-2027-bill");
  });

  it("is empty for words with no letter or number", () => {
    expect(slugOf("?!")).toBe("");
  });
});
