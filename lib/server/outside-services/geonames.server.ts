import "server-only";
import JSZip from "jszip";
import { geonamesFake } from "@/lib/server/fixtures/fakes/geonames";
import { OutsideFailure, refusal } from "./outside-failure.server";
import { outsideFetch, type Outside } from "./outside-fetch.server";

const GEONAMES: Outside = { service: "geonames", fake: geonamesFake };

// GeoNames' postal codes (https://download.geonames.org/export/zip/): a
// file for each of about a hundred countries, free to use with credit
// (Creative Commons Attribution 4.0), no key needed. Each is a ZIP archive
// of one text file, named for the country. lib/supporters/postal-codes.ts
// reads the file; this fetches it.

/** The text of GeoNames' file of `country`'s postal codes, by its two-letter code. */
export async function geonamesPostalCodes(country: string): Promise<string> {
  const url = `https://download.geonames.org/export/zip/${country}.zip`;
  const res = await outsideFetch(GEONAMES, url, { cache: "no-store" });
  if (!res.ok) throw refusal("geonames", res, { asked: url });
  const notTheFile = (cause?: unknown) =>
    new OutsideFailure("geonames", "refused", { asked: url, said: `No ${country}.txt in the archive`, cause });
  const archive = await JSZip.loadAsync(await res.arrayBuffer()).catch((cause: unknown) => {
    throw notTheFile(cause);
  });
  const file = archive.file(`${country}.txt`);
  if (!file) throw notTheFile();
  return file.async("string");
}
