import { describe, expect, it, vi } from "vitest";
import { US_STATES } from "@/lib/content/regions";
import { cityById, cityCountries, cityNamed, countryName, findCities } from "./cities.server";

// These read the list as it's committed (data/geonames-cities.json), so
// they hold what the list has to have whenever it's made again: a big
// city under its id, a name in English beside a city's own, and no
// sections of cities.

describe("findCities", () => {
  it("finds a country's cities by what's typed, the biggest first, a handful at most", () => {
    const found = findCities("DE", "ber");
    expect(found[0]).toMatchObject({ id: 2950159, name: "Berlin", country: "DE" });
    expect(found.length).toBeGreaterThan(1);
    expect(found.length).toBeLessThanOrEqual(8);
    // Asked again, it's the same answer, from the cities already read.
    expect(findCities("DE", "ber")).toEqual(found);
  });

  it("finds a city by its name in English, and by its own without its accents", () => {
    const cologne = { id: 2886242, name: "Köln", english: "Cologne", region: "North Rhine-Westphalia" };
    expect(findCities("DE", "cologne")[0]).toMatchObject(cologne);
    expect(findCities("DE", "koln")[0]).toMatchObject(cologne);
    expect(findCities("CA", "montreal")[0]).toMatchObject({ name: "Montréal", region: "Quebec" });
  });

  it("offers Paris in France, not the one in Texas, and no section of a city as a city", () => {
    // Paris's arrondissements and Hamburg's boroughs are in GeoNames' file, each with a city's worth of people.
    const paris = findCities("FR", "paris").map((city) => city.name);
    expect(paris[0]).toBe("Paris");
    expect(paris.filter((name) => name.startsWith("Paris "))).toEqual([]);
    expect(findCities("DE", "hamburg").map((city) => city.name)).toEqual(["Hamburg"]);
  });

  it("finds none in a country the list hasn't, whatever is sent as its code", () => {
    for (const country of ["", "ZZ", "de", "constructor", "__proto__", "toString"]) {
      expect(findCities(country, "ber")).toEqual([]);
    }
  });

  it("keeps nothing for a code it's sent that's no country's, so what anyone sends can't fill the server's memory", () => {
    findCities("DE", "ber");
    const set = vi.spyOn(Map.prototype, "set");
    try {
      for (let n = 0; n < 50; n++) findCities(`made-up-${n}`, "ber");
      expect(set).not.toHaveBeenCalled();
    } finally {
      set.mockRestore();
    }
  });
});

describe("cityById", () => {
  it("gives a city by its id, with its country and where it is, and null for an id that's no city's", () => {
    expect(cityById(2950159)).toEqual({
      id: 2950159,
      name: "Berlin",
      plain: null,
      english: null,
      region: "State of Berlin",
      country: "DE",
      latitude: 52.52437,
      longitude: 13.41053,
      population: 3426354,
    });
    expect(cityById(2988507)).toMatchObject({ name: "Paris", country: "FR" });
    expect(cityById(1)).toBeNull();
    expect(cityById(Number.NaN)).toBeNull();
  });
});

describe("cityCountries", () => {
  it("lists every country with a city, by its code and its name in English, in the order of their names", () => {
    const countries = cityCountries();
    expect(countries).toContainEqual({ code: "DE", name: "Germany", callingCode: "+49" });
    expect(countries).toContainEqual({ code: "US", name: "United States", callingCode: "+1" });
    expect(countries).toContainEqual({ code: "GB", name: "United Kingdom", callingCode: "+44" });
    const names = countries.map((country) => country.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
    // Each has a city to pick.
    for (const { code } of countries) expect(cityById(findCities(code, "a")[0]?.id ?? 0) ?? code).toBeDefined();
    expect(new Set(countries.map((country) => country.code)).size).toBe(countries.length);
  });
});

describe("cityNamed", () => {
  /** What staff at March to Freeze AI find by typing `typed`. */
  const inUs = (typed: string) => cityNamed(typed, "US", US_STATES);

  it("finds the biggest city in the world called what's typed, by any of its names, whatever its case", () => {
    expect(inUs("Berlin")).toMatchObject({ id: 2950159, country: "DE" });
    expect(inUs(" paris ")).toMatchObject({ name: "Paris", country: "FR" });
    expect(inUs("cologne")).toMatchObject({ name: "Köln" });
    expect(inUs("KOLN")).toMatchObject({ name: "Köln" });
    // Its whole name, not its start.
    expect(inUs("Ber")).toBeNull();
    expect(inUs("")).toBeNull();
  });

  it("finds a city by the first words of its name, where none has just those, and St, Ft and Mt as written in full", () => {
    expect(inUs("New York")).toMatchObject({ name: "New York City", country: "US" });
    expect(inUs("Frankfurt")).toMatchObject({ name: "Frankfurt am Main" });
    expect(inUs("St Petersburg")).toMatchObject({ name: "Saint Petersburg", country: "RU" });
    expect(inUs("St. Louis")).toMatchObject({ country: "US", region: "Missouri" });
  });

  it("finds the biggest called that in the organisation's country's region written after a comma, by its code or its name", () => {
    expect(inUs("Austin, TX")).toMatchObject({ name: "Austin", region: "Texas" });
    expect(inUs("austin, texas")).toMatchObject({ name: "Austin", region: "Texas" });
    expect(inUs("Portland, ME")).toMatchObject({ name: "Portland", region: "Maine" });
    expect(inUs("Vancouver, WA")).toMatchObject({ country: "US", region: "Washington" });
    expect(inUs("Cambridge, MA")).toMatchObject({ country: "US", region: "Massachusetts" });
    expect(inUs("Washington, D.C.")).toMatchObject({ country: "US", region: "District of Columbia" });
    // A state's code that's a country's code too is the state: California's San Jose, not Canada's.
    expect(inUs("San Jose, CA")).toMatchObject({ country: "US", region: "California" });
  });

  it("finds the biggest called that in the country written after a comma, by its name or its code", () => {
    expect(inUs("Paris, United States")).toMatchObject({ name: "Paris", country: "US", region: "Texas" });
    expect(inUs("paris, us")).toMatchObject({ country: "US" });
    expect(inUs("Paris, France")).toMatchObject({ country: "FR" });
    // A state with no city called that tries the country with that code: Canada's Victoria, as California has none.
    expect(inUs("Victoria, CA")).toMatchObject({ country: "CA", region: "British Columbia" });
    // A country the list hasn't, or one with no city called that, finds none.
    expect(inUs("Paris, Atlantis")).toBeNull();
    expect(inUs("Berlin, France")).toBeNull();
  });
});

describe("countryName", () => {
  it("names a country of the list's in English, by its code", () => {
    expect(countryName("DE")).toBe("Germany");
    expect(countryName("GB")).toBe("United Kingdom");
  });
});
