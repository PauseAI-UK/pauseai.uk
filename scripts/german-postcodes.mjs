#!/usr/bin/env node
// Makes the two lists that find a German postcode's constituencies for the
// Bundestag, its Wahlkreise:
//
//   npm run data:german-postcodes              # from the files in tmp/german-postcodes/, fetching any that aren't there
//   npm run data:german-postcodes -- --fresh   # fetching every file again
//
// - lib/politicians/wahlkreise.json, each Wahlkreis's name and Land, from
//   the Bundeswahlleiterin's list of them for the election of 2025.
// - tmp/german-postcodes/german-postcodes.json, which isn't committed, the Wahlkreise each postcode reaches into.
//   No official list says that. The Bundeswahlleiterin's says which
//   Wahlkreis each municipality is in, and OpenPLZ's list of streets says
//   which municipalities each postcode is in, so the one is joined to the
//   other by the municipality's official key.
//
// Licences, each asking for credit wherever its data is used:
//
// - The Bundeswahlleiterin's files: "© Die Bundeswahlleiterin, Statistisches
//   Bundesamt, Wiesbaden 2024", under Datenlizenz Deutschland –
//   Namensnennung – Version 2.0 (https://www.govdata.de/dl-de/by-2-0).
// - OpenPLZ's streets (https://github.com/openpotato/openplzapi.data), made
//   from OpenStreetMap: "© OpenStreetMap contributors", under the Open
//   Database License, which a list made from it has to be shared under too.
//
// Run it again when the Wahlkreise change, which they can before each
// election, with the new election's files.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** @typedef {{ name: string, land: string }} Wahlkreis */

const OFFICIAL = "https://www.bundeswahlleiterin.de/dam/jcr";
const FILES = {
  "wahlkreise.csv": `${OFFICIAL}/17e066f6-a0af-42df-a5d2-365dc87769ab/btw25_wahlkreisnamen_utf8.csv`,
  "municipalities.csv": `${OFFICIAL}/aa868597-0e60-476c-bd2b-279c1e9a142a/btw25_wkr_gemeinden_20241130_utf8.csv`,
  "streets.csv": "https://raw.githubusercontent.com/openpotato/openplzapi.data/main/src/de/osm/streets.updated.csv",
};
const DOWNLOADS = join("tmp", "german-postcodes");
const WAHLKREISE = join("lib", "politicians", "wahlkreise.json");
const POSTCODES = join(DOWNLOADS, "german-postcodes.json");

/** How many Wahlkreise there are, by law (section 1 of the Bundeswahlgesetz). */
const HOW_MANY = 299;

/**
 * The rows of one of the Bundeswahlleiterin's files, each as its fields:
 * those that start with a Wahlkreis's number, after lines of explanation
 * that start with # and a line of headings. Its fields are between
 * semicolons, and none is in quotes.
 *
 * @param {string} text
 * @returns {string[][]}
 */
const officialRows = (text) =>
  text
    .split(/\r?\n/)
    .filter((line) => /^\d{3};/.test(line))
    .map((line) => line.split(";"));

/**
 * Each Wahlkreis's name, and its Land's two letters, by its number.
 *
 * @param {string} text
 * @returns {Record<string, Wahlkreis>}
 */
export function readWahlkreise(text) {
  return Object.fromEntries(
    officialRows(text).map(([number, name, , , land]) => [Number(number), { name: name.trim(), land: land.trim() }]),
  );
}

/**
 * The Wahlkreise each municipality is in, by its official key: its Land,
 * its region, its district and its own number, eight digits in all. Most
 * are in one. A city with several has a row for each.
 *
 * @param {string} text
 * @returns {Map<string, Set<number>>}
 */
export function readMunicipalities(text) {
  /** @type {Map<string, Set<number>>} */
  const municipalities = new Map();
  for (const [number, , land, region, district, , own] of officialRows(text)) {
    const key = land + region + district + own;
    municipalities.set(key, (municipalities.get(key) ?? new Set()).add(Number(number)));
  }
  return municipalities;
}

/** A street's postcode and its municipality's key, after its name and either side of its town's, which can be in quotes. */
const STREET = /,(\d{5}),(?:"[^"]*"|[^,"]*),(\d{8}),/;

/**
 * The Wahlkreise each postcode reaches into, in order: every one of each
 * municipality with a street in it. So a postcode in a city with several
 * has them all, as neither list says which part of the city it's in. A
 * street in no municipality of the list is left out.
 *
 * @param {string} streets
 * @param {Map<string, Set<number>>} municipalities
 * @returns {Map<string, number[]>}
 */
export function postcodeWahlkreise(streets, municipalities) {
  /** @type {Map<string, Set<number>>} */
  const postcodes = new Map();
  for (const line of streets.split(/\r?\n/)) {
    const [, postcode, key] = STREET.exec(line) ?? [];
    for (const number of municipalities.get(key) ?? []) {
      postcodes.set(postcode, (postcodes.get(postcode) ?? new Set()).add(number));
    }
  }
  return new Map(
    [...postcodes]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([code, numbers]) => [code, [...numbers].sort((a, b) => a - b)]),
  );
}

/** The text of `file`, fetched into the downloads' folder unless it's there and `fresh` isn't asked. */
async function fetched(file, fresh) {
  const path = join(DOWNLOADS, file);
  if (!existsSync(path) || fresh) {
    console.log(`Fetching ${FILES[file]}`);
    const response = await fetch(FILES[file]);
    if (!response.ok) throw new Error(`${FILES[file]} answered ${response.status}`);
    writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  }
  return readFileSync(path, "utf8");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const fresh = process.argv.includes("--fresh");
  mkdirSync(DOWNLOADS, { recursive: true });
  const [names, places, streets] = await Promise.all(Object.keys(FILES).map((file) => fetched(file, fresh)));
  const wahlkreise = readWahlkreise(names);
  const postcodes = postcodeWahlkreise(streets, readMunicipalities(places));
  // A page of HTML in place of a file, or a file whose columns have changed, reads as few rows or none.
  const found = Object.keys(wahlkreise).length;
  const reached = new Set([...postcodes.values()].flat()).size;
  if (found !== HOW_MANY || reached !== HOW_MANY) {
    throw new Error(
      `Found ${found} Wahlkreise, and postcodes in ${reached}, not ${HOW_MANY}: has a file in ${DOWNLOADS} changed shape? Nothing was written.`,
    );
  }
  writeFileSync(WAHLKREISE, `${JSON.stringify(wahlkreise, null, 2)}\n`);
  writeFileSync(
    POSTCODES,
    `{\n${[...postcodes].map(([code, numbers]) => `"${code}": ${JSON.stringify(numbers)}`).join(",\n")}\n}\n`,
  );
  const several = [...postcodes.values()].filter((numbers) => numbers.length > 1).length;
  console.log(
    `Wrote ${Object.keys(wahlkreise).length} Wahlkreise, and ${postcodes.size} postcodes, ${several} of them in more than one.`,
  );
}
