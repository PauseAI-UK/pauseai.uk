import { describe, expect, it } from "vitest";
import {
  biggestBeginning,
  biggestNamed,
  citiesMatching,
  cityPlace,
  MOST_OFFERED,
  readCityLines,
  type ListedCity,
} from "./cities";

/** A made-up country's cities, as its lines of the list: the biggest first. */
const LINES = [
  "10\tKöstadt\tKoestadt\tCoastville\tNorthshire\t50.5\t6.25\t900000",
  "11\tSan Példa\tSan Pelda\t\tSouthshire\t-51.25\t6\t400000",
  "12\tFurt am Fluss\t\t\t\t51.5\t6.5\t300000",
  "13\tNeu-Köstadt\tNeu-Koestadt\t\tNorthshire\t50.6\t6.3\t20000",
].join("\n");

describe("readCityLines", () => {
  it("reads each city of a country, with null for a name or a region it hasn't", () => {
    expect(readCityLines("ZZ", LINES)).toEqual([
      {
        id: 10,
        name: "Köstadt",
        plain: "Koestadt",
        english: "Coastville",
        region: "Northshire",
        country: "ZZ",
        latitude: 50.5,
        longitude: 6.25,
        population: 900000,
      },
      {
        id: 11,
        name: "San Példa",
        plain: "San Pelda",
        english: null,
        region: "Southshire",
        country: "ZZ",
        latitude: -51.25,
        longitude: 6,
        population: 400000,
      },
      {
        id: 12,
        name: "Furt am Fluss",
        plain: null,
        english: null,
        region: null,
        country: "ZZ",
        latitude: 51.5,
        longitude: 6.5,
        population: 300000,
      },
      expect.objectContaining({ id: 13, name: "Neu-Köstadt" }),
    ]);
  });
});

describe("citiesMatching", () => {
  const cities = readCityLines("ZZ", LINES);
  const found = (typed: string, most?: number) => citiesMatching(cities, typed, most).map((city) => city.id);

  it("finds a city by the start of its name, or of a word of it after a space or a hyphen, in the list's order", () => {
    expect(found("Kö")).toEqual([10, 13]);
    expect(found("san")).toEqual([11]);
    expect(found("pél")).toEqual([11]);
    expect(found("am fl")).toEqual([12]);
    // Not by letters in the middle of a word.
    expect(found("stadt")).toEqual([]);
    expect(found("urt")).toEqual([]);
  });

  it("finds one by its name in plain letters or in English, whatever the case, accents or spaces of what's typed", () => {
    expect(found("ko")).toEqual([10, 13]);
    expect(found("KOEST")).toEqual([10, 13]);
    expect(found("coast")).toEqual([10]);
    expect(found("  san   pelda ")).toEqual([11]);
    expect(found("SAN PÉLDA")).toEqual([11]);
  });

  it("finds none for nothing typed, and no more than it's asked for, a handful unless told", () => {
    expect(found("")).toEqual([]);
    expect(found("   ")).toEqual([]);
    expect(found("k", 1)).toEqual([10]);
    const many: ListedCity[] = Array.from({ length: MOST_OFFERED + 3 }, (_, index) => ({
      ...cities[0],
      id: 100 + index,
    }));
    expect(citiesMatching(many, "k").map((city) => city.id)).toEqual(
      Array.from({ length: MOST_OFFERED }, (_, index) => 100 + index),
    );
  });
});

describe("cityPlace", () => {
  it("says a city's name in English where it has one, its region unless that's its own name, and its country", () => {
    const koeln = { id: 10, name: "Köstadt", english: "Coastville", region: "Northshire" };
    expect(cityPlace(koeln, "Exampleland")).toBe("Coastville, Northshire, Exampleland");
    expect(cityPlace({ ...koeln, english: null }, "Exampleland")).toBe("Northshire, Exampleland");
    expect(cityPlace({ ...koeln, english: null, region: "Köstadt" }, "Exampleland")).toBe("Exampleland");
    expect(cityPlace({ ...koeln, english: null, region: null }, "Exampleland")).toBe("Exampleland");
  });
});

describe("biggestNamed", () => {
  const cities = readCityLines("ZZ", LINES);
  const twin = { ...cities[1], id: 14, name: "Koestadt", plain: null, english: null, population: 950000 };

  it("finds a city by its whole name, in any of the ways the list has it, whatever its case or accents", () => {
    expect(biggestNamed(cities, "köstadt")?.id).toBe(10);
    expect(biggestNamed(cities, " KOESTADT ")?.id).toBe(10);
    expect(biggestNamed(cities, "Coastville")?.id).toBe(10);
    expect(biggestNamed(cities, "furt am  fluss")?.id).toBe(12);
    // A part of its name isn't its name.
    expect(biggestNamed(cities, "Furt")).toBeNull();
    expect(biggestNamed(cities, "")).toBeNull();
    expect(biggestNamed([], "Köstadt")).toBeNull();
  });

  it("finds the bigger of two called the same, wherever each is in the list", () => {
    expect(biggestNamed([...cities, twin], "Koestadt")?.id).toBe(14);
    expect(biggestNamed([twin, ...cities], "Koestadt")?.id).toBe(14);
    expect(biggestNamed([{ ...twin, population: 10 }, ...cities], "Koestadt")?.id).toBe(10);
  });

  it("reads St, Ft and Mt at a name's start as Saint, Fort and Mount, without its full stops", () => {
    const saints = readCityLines(
      "ZZ",
      [
        "20\tSaint Example\t\t\t\t1\t1\t5000",
        "21\tFort Example\t\t\t\t1\t1\t4000",
        "22\tMount Example\t\t\t\t1\t1\t3000",
      ].join("\n"),
    );
    expect(biggestNamed(saints, "St. Example")?.id).toBe(20);
    expect(biggestNamed(saints, "ft example")?.id).toBe(21);
    expect(biggestNamed(saints, "Mt Example")?.id).toBe(22);
    // Only at the start, and only the word.
    expect(biggestNamed(saints, "Example St")).toBeNull();
    expect(biggestNamed(saints, "Stexample")).toBeNull();
  });
});

describe("biggestBeginning", () => {
  const cities = readCityLines("ZZ", LINES);

  it("finds the biggest whose name starts with the whole words typed, and none for part of a word", () => {
    expect(biggestBeginning(cities, "furt")?.id).toBe(12);
    expect(biggestBeginning(cities, "Furt am")?.id).toBe(12);
    expect(biggestBeginning(cities, "san")?.id).toBe(11);
    expect(biggestBeginning(cities, "fur")).toBeNull();
    // Its whole name is no beginning of it.
    expect(biggestBeginning(cities, "Furt am Fluss")).toBeNull();
  });
});
