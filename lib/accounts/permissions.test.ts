import { describe, expect, it } from "vitest";
import { isStaffEmail, kept } from "./permissions";

describe("permissions", () => {
  it("keeps ticks once each, in order, leaving out a part its ticked section opens", () => {
    expect(kept(["supporters/people", "outreach/press", "supporters", "outreach/press", "admin/errors"])).toEqual([
      "admin/errors",
      "outreach/press",
      "supporters",
    ]);
    expect(kept([])).toEqual([]);
  });

  it("takes an address at one of an organisation's staff domains, exactly, and nothing else", () => {
    const domains = ["pauseai.uk", "safeaialliance.us"];
    expect(isStaffEmail("jo@pauseai.uk", domains)).toBe(true);
    expect(isStaffEmail("Jo@SafeAIAlliance.US", domains)).toBe(true);
    expect(isStaffEmail("jo@sub.pauseai.uk", domains)).toBe(false);
    expect(isStaffEmail("jo@pauseai.uk", ["safeaialliance.us"])).toBe(false);
    expect(isStaffEmail("jo@pauseai.uk@pauseai.uk", domains)).toBe(false);
    expect(isStaffEmail("jo bloggs@pauseai.uk", domains)).toBe(false);
    expect(isStaffEmail("@pauseai.uk", domains)).toBe(false);
    expect(isStaffEmail("pauseai.uk", domains)).toBe(false);
  });
});
