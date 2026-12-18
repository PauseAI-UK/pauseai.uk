import "server-only";
import list from "@/data/geonames-cities.json";
import { biggestNamed, citiesMatching, comparable, readCityLines, type ListedCity, type ListedCountry } from "./cities";

// The list of the world's cities itself (./cities.ts), which only the
// server holds, as it's far too big to send a browser: a form asks the
// server for the cities that match what someone has typed, and sends back
// the id of the one they pick. From GeoNames, free to use with credit, which a form
// that offers the cities gives. A country's cities are read from the list
// when one is first asked for, and kept.

/** The list as it's kept: each country's name, and its cities as lines, by its code. */
const LIST: { countries: Readonly<Record<string, string>>; cities: Readonly<Record<string, string>> } = list;

/** Each country's cities, once read. */
const read = new Map<string, readonly ListedCity[]>();

/** The cities of the country with the code `country`, the biggest first, or none for a code the list hasn't. */
function citiesOf(country: string): readonly ListedCity[] {
  const had = read.get(country);
  if (had) return had;
  // Its own keys alone: what someone sends as a code may be the name of something every object has.
  const cities = Object.hasOwn(LIST.cities, country) ? readCityLines(country, LIST.cities[country]) : [];
  read.set(country, cities);
  return cities;
}

/** Every city, by its id, once any has been asked for by one, or by its name. */
let byId: Map<number, ListedCity> | undefined;

/** Every city, by its id (byId), read when first asked for. */
function everyCity(): Map<number, ListedCity> {
  byId ??= new Map(
    Object.keys(LIST.cities)
      .flatMap(citiesOf)
      .map((city) => [city.id, city]),
  );
  return byId;
}

/**
 * The cities of the country with the code `country` that match what's
 * `typed` (citiesMatching()), the biggest first, a handful at most. None
 * for a country the list hasn't.
 */
export function findCities(country: string, typed: string): ListedCity[] {
  return citiesMatching(citiesOf(country), typed);
}

/**
 * The city with the id `id`, or null if the list has none, for what takes
 * a form to check the city it was sent is one, and in the country it says.
 */
export function cityById(id: number): ListedCity | null {
  return everyCity().get(id) ?? null;
}

/** The name in English of the country with the code `code`, one of the list's. */
export function countryName(code: string): string {
  return LIST.countries[code];
}

/** The code of the country `written` means, by its code or its name in English, whatever its case, if the list has it. */
function countryWritten(written: string): string | undefined {
  const wanted = comparable(written);
  return Object.keys(LIST.countries).find(
    (code) => code.toLowerCase() === wanted || comparable(LIST.countries[code]) === wanted,
  );
}

/**
 * The city a name `typed` means, for what finds a place from words, as
 * the supporters list's Near filter does: the biggest in the world called
 * that (biggestNamed()), so "Paris" is France's. With a country after a
 * comma, by its name or its code, the biggest called that there: "Paris,
 * United States", or "Paris, US", is the one in Texas. Null for a name no
 * city has.
 */
export function cityNamed(typed: string): ListedCity | null {
  const anywhere = biggestNamed([...everyCity().values()], typed);
  const comma = typed.lastIndexOf(",");
  if (anywhere || comma < 0) return anywhere;
  const country = countryWritten(typed.slice(comma + 1));
  return country ? biggestNamed(citiesOf(country), typed.slice(0, comma)) : null;
}

/** Every country with a city in the list, by its code and its name in English, in the order of their names. */
export function cityCountries(): ListedCountry[] {
  return Object.entries(LIST.countries)
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}
