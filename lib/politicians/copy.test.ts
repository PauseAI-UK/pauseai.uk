import { expect, it } from "vitest";
import { politiciansCopy } from "./copy";
import { COUNTRIES, HOUSES, PERSON_STATUSES } from "./filters";

it("puts the number in the politicians list's total", () => {
  expect(politiciansCopy.politicians.total(7)).toContain("7");
});

it("names every house, nation and status a politician can have", () => {
  expect(Object.keys(politiciansCopy.houses)).toEqual([...HOUSES]);
  expect(Object.keys(politiciansCopy.countries)).toEqual([...COUNTRIES]);
  expect(Object.keys(politiciansCopy.personStatuses)).toEqual([...PERSON_STATUSES]);
});
