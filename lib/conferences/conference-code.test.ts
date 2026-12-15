import { describe, expect, it } from "vitest";
import { CONFERENCE_CODE, codeOf, hasNightsForm } from "./conference-code";
import { PAUSECON_DAYS } from "./pausecon-uk-2027";

describe("the conferences' code", () => {
  it("is a conference's by its slug, and none for one staff made that the code has nothing for", () => {
    expect(codeOf("pausecon-uk-2027")).toBe(CONFERENCE_CODE["pausecon-uk-2027"]);
    expect(codeOf("donate")).toBeNull();
    expect(codeOf("hasOwnProperty")).toBeNull();
  });

  it("says which conferences have a nights form", () => {
    expect(hasNightsForm("pausecon-uk-2027")).toBe(true);
    expect(hasNightsForm("pausecon")).toBe(false);
  });

  it("gives PauseCon's form every one of its days, in the order they start", () => {
    const { days } = CONFERENCE_CODE["pausecon-uk-2027"];
    expect(days.map(({ key }) => key)).toEqual([...PAUSECON_DAYS]);
    const starts = days.map(({ on, from }) => `${on} ${from}`);
    expect(starts).toEqual([...starts].sort());
  });
});
