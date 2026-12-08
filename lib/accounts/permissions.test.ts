import { describe, expect, it } from "vitest";
import { isStaffEmail, kept, NEW_ACCOUNT } from "./permissions";

describe("permissions", () => {
  it("keeps ticks once each, in order, leaving out a part its ticked section opens", () => {
    expect(kept(["supporters/people", "outreach/press", "supporters", "outreach/press", "admin/errors"])).toEqual([
      "admin/errors",
      "outreach/press",
      "supporters",
    ]);
    expect(kept([])).toEqual([]);
    expect(kept(NEW_ACCOUNT)).toEqual(["outreach/press", "politicians/asks"]);
  });

  it("knows an address at pauseai.uk and nothing else", () => {
    expect(isStaffEmail("jo@pauseai.uk")).toBe(true);
    expect(isStaffEmail("jo@sub.pauseai.uk")).toBe(false);
  });
});
