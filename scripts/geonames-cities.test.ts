import { describe, expect, it } from "vitest";
import { cityList, englishNames, readCities, readCountries, readRegions } from "./geonames-cities.mjs";

/** A line of `cities15000.txt`, in GeoNames' columns, of which these are the ones the list is made from. */
function cityLine(
  id: number,
  name: string,
  ascii: string,
  [latitude, longitude]: [string, string],
  kind: string,
  country: string,
  region: string,
  population: number,
): string {
  const fields = Array.from({ length: 19 }, () => "");
  Object.assign(fields, {
    0: String(id),
    1: name,
    2: ascii,
    4: latitude,
    5: longitude,
    6: "P",
    7: kind,
    8: country,
    10: region,
    14: String(population),
  });
  return fields.join("\t");
}

/** A line of `alternateNamesV2.txt`: a name of the place `id`, in `language`, with a 1 for each of `marks`. */
function nameLine(id: number, language: string, name: string, marks: ("preferred" | "colloquial" | "historic")[] = []) {
  const mark = (which: (typeof marks)[number]) => (marks.includes(which) ? "1" : "");
  return ["9", String(id), language, name, mark("preferred"), "", mark("colloquial"), mark("historic"), "", ""].join(
    "\t",
  );
}

const REGIONS = "ZZ.01\tNorthshire\tNorthshire\t1\nZZ.02\tSouthshire\tSouthshire\t2\nYY.01\tEastland\tEastland\t3\n";

const CITIES = [
  cityLine(10, "Köstadt", "Kostadt", ["50.5", "6.25"], "PPLA", "ZZ", "01", 900000),
  cityLine(11, "Smallville", "Smallville", ["51.0", "6.0"], "PPLC", "ZZ", "02", 4000),
  cityLine(12, "Middleton", "Middleton", ["51.5", "6.5"], "PPL", "ZZ", "02", 15000),
  // A section of a city, a place no longer lived in, and a village that's no capital: none is a city.
  cityLine(13, "Köstadt-Nord", "Kostadt-Nord", ["50.6", "6.25"], "PPLX", "ZZ", "01", 200000),
  cityLine(14, "Oldtown", "Oldtown", ["50.0", "6.0"], "PPLQ", "ZZ", "01", 30000),
  cityLine(15, "Hamlet", "Hamlet", ["50.1", "6.1"], "PPLG", "ZZ", "01", 14999),
  // A numbered part of a city, listed as a place like any other; and a place in another country that only looks like one.
  cityLine(16, "Köstadt 07 Altstadt", "Kostadt 07 Altstadt", ["50.5", "6.2"], "PPL", "ZZ", "01", 80000),
  cityLine(21, "Köstadt 2", "Kostadt 2", ["-11.0", "-51.0"], "PPL", "YY", "01", 30000),
  // A region GeoNames' list of regions hasn't.
  cityLine(20, "Porto Exemplo", "Porto Exemplo", ["-10.0", "-50.0"], "PPLC", "YY", "99", 600000),
  "",
].join("\n");

describe("readRegions and readCountries", () => {
  it("read each region's name by its country's code and its own, and each country's by its code, past the lines of explanation", () => {
    expect(readRegions(REGIONS).get("ZZ.02")).toBe("Southshire");
    const countries = readCountries(
      "# ISO\tISO3\tand so on\n#ISO\tISO3\tISO-Numeric\tfips\tCountry\nZZ\tZZZ\t999\tZZ\tZedland\tKöstadt\nYY\tYYY\t998\tYY\tWyeland \tWyeton\n\n",
    );
    expect([...countries]).toEqual([
      ["ZZ", "Zedland"],
      ["YY", "Wyeland"],
    ]);
  });
});

describe("readCities", () => {
  it("reads each city with its region's name, leaving out what isn't a city someone lives in, and a small place that's no capital", () => {
    expect(readCities(CITIES, readRegions(REGIONS))).toEqual([
      {
        id: 10,
        name: "Köstadt",
        ascii: "Kostadt",
        country: "ZZ",
        region: "Northshire",
        latitude: "50.5",
        longitude: "6.25",
        population: 900000,
      },
      expect.objectContaining({ id: 11, name: "Smallville", region: "Southshire", population: 4000 }),
      expect.objectContaining({ id: 12, name: "Middleton" }),
      expect.objectContaining({ id: 21, name: "Köstadt 2", country: "YY", region: "Eastland" }),
      expect.objectContaining({ id: 20, name: "Porto Exemplo", country: "YY", region: "" }),
    ]);
  });
});

describe("englishNames", () => {
  const cities = readCities(CITIES, readRegions(REGIONS));

  it("gives a city its name in English where it has one that isn't its own: the preferred, else the first, never a colloquial or a historic one", async () => {
    const names = [
      nameLine(10, "de", "Köstadt"),
      nameLine(10, "en", "Costead", ["historic"]),
      nameLine(10, "en", "Kay Town", ["colloquial"]),
      nameLine(10, "en", "Kostown"),
      nameLine(10, "en", "Coastville", ["preferred"]),
      nameLine(10, "en", "Kostead"),
      // The first given, with none preferred.
      nameLine(20, "en", "Example Port"),
      nameLine(20, "en", "Port Example"),
      // A place that isn't one of the cities.
      nameLine(13, "en", "North Coastville", ["preferred"]),
    ];
    expect([...(await englishNames(names, cities))]).toEqual([
      [10, "Coastville"],
      [20, "Example Port"],
    ]);
  });

  it("gives none to a city whose own name is among its English ones, wherever in them it comes", async () => {
    const names = [
      nameLine(11, "en", "Smallville"),
      nameLine(11, "en", "Small City", ["preferred"]),
      nameLine(12, "en", "Middle Town", ["preferred"]),
      nameLine(12, "en", "Middleton"),
      nameLine(20, "en", "Example Port"),
      nameLine(20, "en", "Porto Exemplo"),
    ];
    // An async source too, as the script reads the file a line at a time.
    async function* asTheyCome() {
      yield* names;
    }
    expect([...(await englishNames(asTheyCome(), cities))]).toEqual([]);
  });
});

describe("cityList", () => {
  const cities = readCities(CITIES, readRegions(REGIONS));
  const countries = new Map([
    ["ZZ", "Zedland"],
    ["YY", "Wyeland"],
    ["XX", "A country with no city"],
  ]);

  it("lists each country with a city, and its cities as lines, the biggest first, a name written again only where it differs", () => {
    const list = cityList(cities, new Map([[10, "Coastville"]]), countries, "2026-12-18");
    expect(list).toEqual({
      source: "GeoNames (https://download.geonames.org/export/dump/), Creative Commons Attribution 4.0",
      asOf: "2026-12-18",
      countries: { YY: "Wyeland", ZZ: "Zedland" },
      cities: {
        YY: [
          "20\tPorto Exemplo\t\t\t\t-10.0\t-50.0\t600000",
          "21\tKöstadt 2\tKostadt 2\t\tEastland\t-11.0\t-51.0\t30000",
        ].join("\n"),
        ZZ: [
          "10\tKöstadt\tKostadt\tCoastville\tNorthshire\t50.5\t6.25\t900000",
          "12\tMiddleton\t\t\tSouthshire\t51.5\t6.5\t15000",
          "11\tSmallville\t\t\tSouthshire\t51.0\t6.0\t4000",
        ].join("\n"),
      },
    });
    expect(Object.keys(list.countries)).toEqual(["YY", "ZZ"]);
  });

  it("puts two cities of one size in the order of their ids, so the list is the same each time it's made", () => {
    const twins = [
      cityLine(31, "Later", "Later", ["1", "1"], "PPL", "ZZ", "01", 20000),
      cityLine(30, "Sooner", "Sooner", ["2", "2"], "PPL", "ZZ", "01", 20000),
    ].join("\n");
    const list = cityList(readCities(twins, new Map()), new Map(), countries, "2026-12-18");
    expect(list.cities.ZZ.split("\n").map((line) => line.split("\t")[1])).toEqual(["Sooner", "Later"]);
  });

  it("stops at files that have changed shape: no cities, or a country with no name", () => {
    expect(() => cityList([], new Map(), countries, "2026-12-18")).toThrow(/no cities/);
    expect(() => cityList(cities, new Map(), new Map([["ZZ", "Zedland"]]), "2026-12-18")).toThrow(/no name for YY/);
  });
});
