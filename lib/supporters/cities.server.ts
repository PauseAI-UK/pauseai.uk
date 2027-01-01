import "server-only";
import list from "@/data/geonames-cities.json";
import { callingCode } from "@/lib/phone";
import {
  biggestBeginning,
  biggestNamed,
  citiesMatching,
  comparable,
  readCityLines,
  type ListedCity,
  type ListedCountry,
} from "./cities";

// The list of the world's cities itself (./cities.ts), which only the
// server holds, as it's far too big to send a browser: a form asks the
// server for the cities that match what someone has typed, and sends back
// the id of the one they pick. From GeoNames, free to use with credit
// (CC BY 4.0). A country's cities are read from the list
// when one is first asked for, and kept.

/** The list as it's kept: each country's name, and its cities as lines, by its code. */
const LIST: { countries: Readonly<Record<string, string>>; cities: Readonly<Record<string, string>> } = list;

/** Each country's cities, once read: the list's countries alone, so what's sent as a code adds nothing. */
const read = new Map<string, readonly ListedCity[]>();

/** The cities of the country with the code `country`, the biggest first, or none for a code the list hasn't. */
function citiesOf(country: string): readonly ListedCity[] {
  // Its own keys alone: what someone sends as a code may be the name of something every object has.
  if (!Object.hasOwn(LIST.cities, country)) return [];
  const had = read.get(country);
  if (had) return had;
  const cities = readCityLines(country, LIST.cities[country]);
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

/** The name of the one of `regions`, names by code, that `written` means, by its code or its name, whatever its case or full stops: "D.C.". */
function regionWritten(written: string, regions: Readonly<Record<string, string>>): string | undefined {
  const wanted = comparable(written.replace(/\./g, ""));
  return Object.entries(regions).find(
    ([code, name]) => comparable(code) === wanted || comparable(name) === wanted,
  )?.[1];
}

/** The biggest of `cities` called `name` (biggestNamed()), or else whose name starts with it (biggestBeginning()). */
function named(cities: readonly ListedCity[], name: string): ListedCity | null {
  return biggestNamed(cities, name) ?? biggestBeginning(cities, name);
}

/**
 * The city a name `typed` means, for what finds a place from words, as an
 * organisation's supporters list's Near filter does, `home` the code of
 * the organisation's country and `regions` the names of its regions, by
 * their codes. It's the biggest in the world called that, so "Paris" is
 * France's, or, where none is, whose name starts with it, so "New York" is
 * New York City (named()). After a comma there can be one of the home
 * country's regions, by its code or its name, for the biggest called that
 * there: "Austin, TX". Or else a country, by its name or its code, for the
 * biggest called that there: "Paris, United States", or "Paris, US", is
 * the one in Texas. A region is tried first, so "San Jose, CA" is
 * California's, and a country after it, so "Victoria, CA" is Canada's, as
 * California has none. Null for a name no city has.
 */
export function cityNamed(typed: string, home: string, regions: Readonly<Record<string, string>>): ListedCity | null {
  const everywhere = [...everyCity().values()];
  // A few cities' names have a comma, so the whole of what's typed is a name first.
  const whole = biggestNamed(everywhere, typed);
  const comma = typed.lastIndexOf(",");
  if (whole || comma < 0) return whole ?? biggestBeginning(everywhere, typed);
  const name = typed.slice(0, comma);
  const after = typed.slice(comma + 1);
  const region = regionWritten(after, regions);
  const inRegion =
    region === undefined
      ? null
      : named(
          citiesOf(home).filter((city) => city.region === region),
          name,
        );
  if (inRegion) return inRegion;
  const country = countryWritten(after);
  return country ? named(citiesOf(country), name) : null;
}

/** Every country with a city in the list, by its code and its name in English, with its calling code, in the order of their names. */
export function cityCountries(): ListedCountry[] {
  return Object.entries(LIST.countries)
    .map(([code, name]) => ({ code, name, callingCode: callingCode(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}
