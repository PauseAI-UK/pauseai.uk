import { describe, expect, it } from "vitest";
import { PERSON_STATUSES } from "@/lib/politicians/filters";
import { staffVocabulary } from "./staff-vocabulary";

describe("staff vocabulary", () => {
  it("names every status a person can have in office", () => {
    expect(Object.keys(staffVocabulary.personStatuses)).toEqual([...PERSON_STATUSES]);
  });
});
