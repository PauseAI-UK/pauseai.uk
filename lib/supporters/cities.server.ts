import "server-only";
import list from "@/data/geonames-cities.json";
import { citiesMatching, readCityLines, type ListedCity, type ListedCountry } from "./cities";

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

/** Every city, by its id, once any has been asked for by one. */
let byId: Map<number, ListedCity> | undefined;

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
  byId ??= new Map(
    Object.keys(LIST.cities)
      .flatMap(citiesOf)
      .map((city) => [city.id, city]),
  );
  return byId.get(id) ?? null;
}

/** Every country with a city in the list, by its code and its name in English, in the order of their names. */
export function cityCountries(): ListedCountry[] {
  return Object.entries(LIST.countries)
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}
