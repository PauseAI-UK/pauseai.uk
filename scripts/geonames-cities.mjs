#!/usr/bin/env node
// Makes the list of the world's cities a form offers someone to pick theirs
// from (data/geonames-cities.json, which lib/supporters/cities.server.ts
// reads), from GeoNames' files (https://download.geonames.org/export/dump/,
// its readme.txt), which are free to use with credit (Creative Commons
// Attribution 4.0):
//
//   npm run data:cities              # from the files in tmp/geonames/, fetching any that aren't there
//   npm run data:cities -- --fresh   # fetching every file again
//
// Run it to bring the list up to date, and commit what it writes. Nothing
// else fetches these files: the site and its tests read only the list.
//
// A city is a place in `cities15000`, GeoNames' cities of more than 15,000
// people and every country's capital, but for a section of a city, such as
// "Hamburg-Nord" or "Paris 15 Vaugirard", a place no longer lived in, and a
// place under 15,000 that isn't a capital. Each has its region's name (`admin1CodesASCII`) and,
// where GeoNames gives one that isn't its name, its name in English
// (`alternateNamesV2`), as "Cologne" is Köln's. A country is one with a
// city, by its name in `countryInfo`.
//
// `alternateNamesV2.zip` unpacks to most of a gigabyte, so it's read a line
// at a time from `unzip -p`, which this needs installed.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const SOURCE = "https://download.geonames.org/export/dump/";
const DOWNLOADS = join("tmp", "geonames");
const LIST = join("data", "geonames-cities.json");

/** GeoNames' files the list is made from. */
const FILES = ["cities15000.zip", "admin1CodesASCII.txt", "countryInfo.txt", "alternateNamesV2.zip"];

/** GeoNames' codes for a place that isn't a city someone lives in: a section of one, and one that's historical, abandoned or destroyed. */
const NOT_A_CITY = new Set(["PPLX", "PPLH", "PPLCH", "PPLQ", "PPLW"]);

/** The fewest people a place has to have to be listed, unless it's its country's capital (PPLC). */
const SMALLEST = 15000;

/**
 * @typedef {{ id: number, name: string, ascii: string, country: string, region: string,
 *   latitude: string, longitude: string, population: number }} City
 */

/** A file's lines that hold something. */
const linesOf = (/** @type {string} */ text) => text.split("\n").filter((line) => line.trim() !== "");

/**
 * Each first-level region's name, by its country's code and its own
 * ("DE.16"), from `admin1CodesASCII.txt`: a line each, its code then its
 * name, between tabs.
 *
 * @param {string} text
 * @returns {Map<string, string>}
 */
export function readRegions(text) {
  return new Map(linesOf(text).map((line) => /** @type {[string, string]} */ (line.split("\t").slice(0, 2))));
}

/**
 * Each country's name in English, by its two-letter code, from
 * `countryInfo.txt`: a line each, its code first and its name fifth,
 * between tabs, after lines of explanation that start with #. A name is
 * kept without a space GeoNames leaves at its end.
 *
 * @param {string} text
 * @returns {Map<string, string>}
 */
export function readCountries(text) {
  return new Map(
    linesOf(text)
      .filter((line) => !line.startsWith("#"))
      .map((line) => line.split("\t"))
      .map((fields) => [fields[0], fields[4].trim()]),
  );
}

/**
 * The cities in `cities15000.txt`: a line each, in the columns GeoNames'
 * readme gives its `geoname` table, of which the first is its id, the
 * second its name, the third that name in plain letters, the fifth and
 * sixth where it is, the eighth what kind of place it is, the ninth its
 * country's code, the eleventh its region's and the fifteenth how many
 * live there. Where it is stays as text, as GeoNames wrote it. A place that
 * isn't a city someone lives in is left out (NOT_A_CITY), and one too
 * small that isn't a capital (SMALLEST).
 *
 * @param {string} text
 * @param {Map<string, string>} regions
 * @returns {City[]}
 */
export function readCities(text, regions) {
  const cities = linesOf(text)
    .map((line) => line.split("\t"))
    .filter((fields) => {
      const [kind, population] = [fields[7], Number(fields[14])];
      return !NOT_A_CITY.has(kind) && (population >= SMALLEST || kind === "PPLC");
    })
    .map((fields) => ({
      id: Number(fields[0]),
      name: fields[1],
      ascii: fields[2],
      country: fields[8],
      region: regions.get(`${fields[8]}.${fields[10]}`) ?? "",
      latitude: fields[4],
      longitude: fields[5],
      population: Number(fields[14]),
    }));
  // A numbered part of a city in the list, which GeoNames has as a place like any other, as it has Paris's
  // arrondissements: the city's name, then a number.
  const named = new Set(cities.map((city) => `${city.country}\t${city.name}`));
  return cities.filter((city) => {
    const [, whole] = /^(.+?) \d+\b/.exec(city.name) ?? [];
    return !(whole && named.has(`${city.country}\t${whole}`));
  });
}

/**
 * Each city's name in English, by its id, for a city that has one that
 * isn't its name: from the lines of `alternateNamesV2.txt`, each a name of
 * a place, its fields between tabs, of which the second is the place's id,
 * the third the language's code, the fourth the name, and the fifth, seventh
 * and eighth a 1 where the name is the preferred one, a colloquial one or a
 * historic one. A city's is the one marked preferred, else the first given,
 * leaving out the colloquial and the historic, as Kyiv's is "Kyiv", though
 * "Kiev" is listed first. A city with its own name among them has none, as
 * its name is English already.
 *
 * @param {AsyncIterable<string> | Iterable<string>} lines
 * @param {City[]} cities
 * @returns {Promise<Map<number, string>>}
 */
export async function englishNames(lines, cities) {
  const names = new Map(cities.map((city) => [city.id, city.name]));
  /** @type {Map<number, { name: string, preferred: boolean }>} */
  const found = new Map();
  for await (const line of lines) {
    const [, id, language, name, preferred, , colloquial, historic] = line.split("\t");
    const city = Number(id);
    if (language !== "en" || !names.has(city) || colloquial === "1" || historic === "1") continue;
    const [own, had] = [names.get(city), found.get(city)];
    // Its own name, once seen, stays; then the first marked preferred; then the first of any.
    if (had?.name === own) continue;
    if (!had || name === own || (preferred === "1" && !had.preferred)) {
      found.set(city, { name, preferred: preferred === "1" });
    }
  }
  return new Map([...found].filter(([id, { name }]) => name !== names.get(id)).map(([id, { name }]) => [id, name]));
}

/**
 * The list as it's kept: each country with a city, by its code, with its
 * name; and each country's cities as lines of text, the biggest first, a
 * city's fields between tabs: its id, its name, that name in plain letters
 * and its name in English, each of those two empty where it's the same as
 * its name, its region, its latitude and longitude, and how many live
 * there. Text, not a list of lists, so that TypeScript, which reads a JSON
 * file it imports to find its type, has a few hundred strings to read.
 *
 * @param {City[]} cities
 * @param {Map<number, string>} english
 * @param {Map<string, string>} countries
 * @param {string} asOf the day the list is made, yyyy-mm-dd
 */
export function cityList(cities, english, countries, asOf) {
  if (cities.length === 0) throw new Error("GeoNames' file has no cities: has it changed shape?");
  const codes = [...new Set(cities.map((city) => city.country))].sort();
  const unnamed = codes.filter((code) => !countries.get(code));
  if (unnamed.length > 0) throw new Error(`countryInfo.txt has no name for ${unnamed.join(", ")}`);
  const line = (/** @type {City} */ city) =>
    [
      city.id,
      city.name,
      city.ascii === city.name ? "" : city.ascii,
      english.get(city.id) ?? "",
      city.region,
      city.latitude,
      city.longitude,
      city.population,
    ].join("\t");
  const biggestFirst = (/** @type {City} */ a, /** @type {City} */ b) => b.population - a.population || a.id - b.id;
  return {
    source: `GeoNames (${SOURCE}), Creative Commons Attribution 4.0`,
    asOf,
    countries: Object.fromEntries(codes.map((code) => [code, countries.get(code)])),
    cities: Object.fromEntries(
      codes.map((code) => [
        code,
        cities
          .filter((city) => city.country === code)
          .sort(biggestFirst)
          .map(line)
          .join("\n"),
      ]),
    ),
  };
}

/** Fetches `file` from GeoNames into the downloads' folder, unless it's there and `fresh` isn't asked. */
async function fetched(file, fresh) {
  const path = join(DOWNLOADS, file);
  if (existsSync(path) && !fresh) return path;
  console.log(`Fetching ${SOURCE}${file}`);
  const response = await fetch(`${SOURCE}${file}`);
  if (!response.ok) throw new Error(`${SOURCE}${file} answered ${response.status}`);
  writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  return path;
}

/** `unzip -p`, giving the text of `entry` in the archive at `path`, to read as it comes. */
function unzipped(path, entry) {
  const unzip = spawn("unzip", ["-p", path, entry], { stdio: ["ignore", "pipe", "inherit"] });
  unzip.on("error", (error) => {
    throw new Error(`Couldn't run unzip, which this needs installed: ${error.message}`);
  });
  return unzip.stdout.setEncoding("utf8");
}

/** The whole text `stream` gives. */
async function textOf(stream) {
  let text = "";
  for await (const chunk of stream) text += chunk;
  return text;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const fresh = process.argv.includes("--fresh");
  mkdirSync(DOWNLOADS, { recursive: true });
  const [citiesZip, regionsFile, countriesFile, namesZip] = await Promise.all(
    FILES.map((file) => fetched(file, fresh)),
  );
  const regions = readRegions(readFileSync(regionsFile, "utf8"));
  const cities = readCities(await textOf(unzipped(citiesZip, "cities15000.txt")), regions);
  const names = createInterface({ input: unzipped(namesZip, "alternateNamesV2.txt"), crlfDelay: Infinity });
  const english = await englishNames(names, cities);
  const list = cityList(
    cities,
    english,
    readCountries(readFileSync(countriesFile, "utf8")),
    new Date().toISOString().slice(0, 10),
  );
  writeFileSync(LIST, `${JSON.stringify(list, null, 1)}\n`);
  console.log(
    `Wrote ${LIST}: ${cities.length} cities in ${Object.keys(list.countries).length} countries, ${english.size} with a name in English of their own.`,
  );
}
