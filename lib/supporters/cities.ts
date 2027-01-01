// The world's cities, for someone to pick theirs from as they type its
// name: what a city in the list is, how a country's cities are read from
// the list as it's kept (data/geonames-cities.json, which
// scripts/geonames-cities.mjs makes from GeoNames' files), and which of
// them match what's typed. ./cities.server.ts holds the list itself.

/** A city in the list. */
export type ListedCity = {
  /** The id GeoNames gives it, which a form entry keeps (form_entries.geonames_id). */
  id: number;
  /** Its name as GeoNames has it, often its name in English, sometimes its own: "Munich", "Köln". */
  name: string;
  /** That name in plain letters, where it isn't that already: "Koeln". */
  plain: string | null;
  /** Its name in English, where GeoNames gives one that isn't its name: "Cologne". */
  english: string | null;
  /** The region it's in, such as a state, by its name, or null where GeoNames names none. */
  region: string | null;
  /** Its country, by the two-letter code GeoNames gives it (ISO 3166). */
  country: string;
  latitude: number;
  longitude: number;
  /** How many people live there, as GeoNames has it, which says the bigger of two cities of one name. */
  population: number;
};

/** A city as a form offers it: what tells it from another of its name, and the id to send back. */
export type OfferedCity = Pick<ListedCity, "id" | "name" | "english" | "region">;

/** A country as a form offers it: its two-letter code (ISO 3166), its name in English, and what its phone numbers start with from abroad, "+47", or null where that isn't known. */
export type ListedCountry = { code: string; name: string; callingCode: string | null };

/**
 * Where an offered city is, to tell it from another of its name: its name
 * in English where it has one of its own, its region unless that's its
 * own name, as Hamburg's is, and its country's name, `country`.
 */
export function cityPlace(city: OfferedCity, country: string): string {
  return [city.english, city.region === city.name ? null : city.region, country].filter(Boolean).join(", ");
}

/** What the route a form asks as someone types answers: the cities that match, the biggest first. */
export type CitiesOffered = { cities: OfferedCity[] };

/** How many cities are offered at most, so the list under the field stays short enough to read. */
export const MOST_OFFERED = 8;

/**
 * `country`'s cities, from its lines of the list: a city a line, the
 * biggest first, its fields between tabs, which are its id, its name, that
 * name in plain letters, its name in English, its region, its latitude
 * and longitude, and how many people live there, with a name or a region
 * it hasn't left empty.
 */
export function readCityLines(country: string, lines: string): ListedCity[] {
  return lines.split("\n").map((line) => {
    const [id, name, plain, english, region, latitude, longitude, population] = line.split("\t");
    return {
      id: Number(id),
      name,
      plain: plain || null,
      english: english || null,
      region: region || null,
      country,
      latitude: Number(latitude),
      longitude: Number(longitude),
      population: Number(population),
    };
  });
}

/** Text as two ways of writing a name are compared: in lower case, without accents, a run of spaces as one. */
export function comparable(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/** Whether `typed`, made comparable, starts `name` or a word of it, after a space or a hyphen. */
function starts(name: string, typed: string): boolean {
  const written = comparable(name);
  return written.startsWith(typed) || written.includes(` ${typed}`) || written.includes(`-${typed}`);
}

/**
 * Those of `cities` whose name, in any of the ways the list has it, starts
 * with what's `typed`, or has a word that does, whatever its case or
 * accents: "ber" finds Berlin, "main" Frankfurt am Main, and "cologne" and
 * "koln" both find Köln. In the order given, the list's being the biggest
 * first, and no more than `most`. Nothing typed finds none.
 */
export function citiesMatching(cities: readonly ListedCity[], typed: string, most = MOST_OFFERED): ListedCity[] {
  const wanted = comparable(typed);
  if (!wanted) return [];
  const found: ListedCity[] = [];
  for (const city of cities) {
    if ([city.name, city.plain, city.english].some((name) => name !== null && starts(name, wanted))) found.push(city);
    if (found.length === most) break;
  }
  return found;
}

/** The words St, Ft and Mt, at the start of a name, in full. */
const IN_FULL: Readonly<Record<string, string>> = { st: "saint", ft: "fort", mt: "mount" };

/**
 * A city's name as staff's words are matched to it: comparable(), without
 * full stops, and with St, Ft or Mt at its start in full, so "St. Louis"
 * and "Saint Louis" are one.
 */
function nameKey(text: string): string {
  return comparable(text.replace(/\./g, "")).replace(/^(st|ft|mt) /, (_, short: string) => `${IN_FULL[short]} `);
}

/** The biggest of `cities` with a name, in any of the ways the list has it, whose nameKey() is `matches`. */
function biggestWhere(cities: readonly ListedCity[], matches: (key: string) => boolean): ListedCity | null {
  return cities
    .filter((city) => [city.name, city.plain, city.english].some((known) => known !== null && matches(nameKey(known))))
    .reduce<ListedCity | null>(
      (biggest, city) => (biggest && biggest.population >= city.population ? biggest : city),
      null,
    );
}

/**
 * The biggest of `cities` called `name`, in any of the ways the list has
 * a city's name, whatever its case, accents or full stops, and St, Ft or
 * Mt for Saint, Fort or Mount: its whole name, so "frankfurt" isn't
 * Frankfurt am Main. Null where none is called that.
 */
export function biggestNamed(cities: readonly ListedCity[], name: string): ListedCity | null {
  const wanted = nameKey(name);
  return biggestWhere(cities, (key) => key === wanted);
}

/**
 * The biggest of `cities` whose name, as biggestNamed() reads it, starts
 * with the whole words `words`, so "frankfurt" is Frankfurt am Main and
 * "new york" New York City, but "frank" is none.
 */
export function biggestBeginning(cities: readonly ListedCity[], words: string): ListedCity | null {
  const wanted = `${nameKey(words)} `;
  return biggestWhere(cities, (key) => key.startsWith(wanted));
}
