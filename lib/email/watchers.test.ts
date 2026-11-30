import { describe, expect, it } from "vitest";
import { watchPlace } from "./watchers";

describe("watchPlace", () => {
  it("puts a draft's Watch by the trail, and anything else's in its band", () => {
    expect(watchPlace(true, "Watch")).toEqual({ trail: "Watch" });
    expect(watchPlace(false, "Watch")).toEqual({ band: "Watch" });
  });
});
