import { describe, expect, it } from "vitest";
import { PERSON_STATUSES } from "@/lib/politicians/filters";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "./organisations";
import { staffTabTitles, staffVocabulary } from "./staff-vocabulary";

describe("staff vocabulary", () => {
  it("names every status a person can have in office", () => {
    expect(Object.keys(staffVocabulary.personStatuses)).toEqual([...PERSON_STATUSES]);
  });

  it("titles the window's tab with the organisation's name as its staff pages say it", () => {
    expect(staffTabTitles(PAUSEAI_UK_ORGANISATION)).toEqual({
      default: "PauseAI Staff",
      template: "%s - PauseAI Staff",
    });
    expect(staffTabTitles(ALLIANCE_ORGANISATION)).toEqual({
      default: "Safe AI Alliance US Staff",
      template: "%s - Safe AI Alliance US Staff",
    });
    expect(staffVocabulary.tabTitle("Supporters", "PauseAI")).toBe("Supporters - PauseAI Staff");
  });
});
