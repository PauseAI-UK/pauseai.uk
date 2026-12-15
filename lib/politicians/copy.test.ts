import { expect, it } from "vitest";
import { houseWords, politiciansCopy } from "./copy";
import { HOUSES, NATIONS, PERSON_STATUSES } from "./filters";

it("puts the number in the politicians list's total", () => {
  expect(politiciansCopy.politicians.total(7)).toContain("7");
});

it("names every house, nation and status a politician can have", () => {
  expect(Object.keys(politiciansCopy.houses)).toEqual([...HOUSES]);
  expect(Object.keys(politiciansCopy.countries)).toEqual([...NATIONS]);
  expect(Object.keys(politiciansCopy.personStatuses)).toEqual([...PERSON_STATUSES]);
});

it("says a house in words by its value as text, and nothing for text that's no house", () => {
  expect(houseWords("lords")).toBe(politiciansCopy.houses.lords);
  expect(houseWords("")).toBeUndefined();
  expect(houseWords("parliament")).toBeUndefined();
});

it("names the body whose list has an address by the politician's house, Parliament for both its Houses", () => {
  const listed = politiciansCopy.politician.aliases.sources.parliament;
  expect(listed("commons")).toBe("Listed on Parliament's website");
  expect(listed("lords")).toBe(listed("commons"));
  expect(listed("scottish-parliament")).toBe("Listed on the Scottish Parliament's website");
  expect(listed("senedd")).toBe("Listed on the Senedd's website");
  expect(listed("ni-assembly")).toBe("Listed on the Northern Ireland Assembly's website");
  // Someone in no body, or whose house isn't given, has the words Parliament's has.
  expect(listed("other")).toBe(listed("commons"));
  expect(listed()).toBe(listed("commons"));
});
