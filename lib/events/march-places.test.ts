import { expect, it } from "vitest";
import { marchPlaceNames, marchPlacesCopy } from "@/lib/content/march-places";
import { MARCHES } from "@/lib/marches";
import { FREEZE_LOZENGES } from "./freeze-signups";
import { MARCH_CITIES, MARCH_PLACES, marchIn, placesAt } from "./march-places";

it("offers every place on each march's page, its own first", () => {
  expect(placesAt("london").map(({ id }) => id)).toEqual([
    "london",
    "san-francisco",
    "new-york",
    "oslo",
    "berlin",
    "munich",
    "canberra",
    "elsewhere",
  ]);
  expect(placesAt("san-francisco").map(({ id }) => id)).toEqual([
    "san-francisco",
    "new-york",
    "london",
    "oslo",
    "berlin",
    "munich",
    "canberra",
    "elsewhere",
  ]);
});

it("gives each city's march", () => {
  expect(MARCH_CITIES.map(({ id }) => id)).toEqual([
    "san-francisco",
    "new-york",
    "london",
    "oslo",
    "berlin",
    "munich",
    "canberra",
  ]);
  expect(marchIn("london")).toBe(MARCHES["uk-2027-04"]);
  expect(marchIn("san-francisco")).toBe(MARCHES["freeze-2027-02"]);
  expect(marchIn("new-york")).toBe(MARCHES["freeze-new-york"]);
  expect(marchIn("oslo")).toBe(MARCHES["freeze-oslo"]);
  expect(marchIn("berlin")).toBe(MARCHES["freeze-berlin"]);
  expect(marchIn("munich")).toBe(MARCHES["freeze-munich"]);
  expect(marchIn("canberra")).toBe(MARCHES["freeze-canberra"]);
});

it("has a lozenge on the form for every place, and no other", () => {
  expect(FREEZE_LOZENGES.map((lozenge) => lozenge.id)).toEqual(MARCH_PLACES.map((place) => place.id));
});

it("names every march's city, on its button and in the count of everyone going", () => {
  for (const { id } of MARCH_CITIES) {
    expect(marchPlaceNames[id]).toBe(marchIn(id).city);
    expect(marchPlacesCopy.going.after).toContain(marchIn(id).city);
  }
  expect(marchPlacesCopy.going.after).toBe(
    "people registered in London, San Francisco, New York, Oslo, Berlin, Munich and Canberra",
  );
});
