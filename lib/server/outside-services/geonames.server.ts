import "server-only";
import JSZip from "jszip";
import { geonamesFake } from "@/lib/server/fixtures/fakes/geonames";
import { OutsideFailure } from "./outside-failure.server";
import { OutsideBinding } from "./outside-binding.server";

class Geonames extends OutsideBinding {
  readonly service = "geonames";
  readonly hosts = ["download.geonames.org"];
  readonly fake = geonamesFake;
  readonly keyFrom = null;
}

const geonames = new Geonames();

// GeoNames' postal codes (https://download.geonames.org/export/zip/): a
// file for each of about a hundred countries, free to use with credit
// (Creative Commons Attribution 4.0), no key needed. Each is a ZIP archive
// of one text file, named for the country. lib/supporters/postal-codes.ts
// reads the file; this fetches it.

/** The text of GeoNames' file of `country`'s postal codes, by its two-letter code. */
export async function geonamesPostalCodes(country: string): Promise<string> {
  const url = `https://download.geonames.org/export/zip/${country}.zip`;
  const res = await geonames.ask(url, { asked: url, cache: "no-store" });
  const notTheFile = (cause?: unknown) =>
    new OutsideFailure("geonames", "unreadable", { asked: url, said: `No ${country}.txt in the archive`, cause });
  const archive = await JSZip.loadAsync(await res.arrayBuffer()).catch((cause: unknown) => {
    throw notTheFile(cause);
  });
  const file = archive.file(`${country}.txt`);
  if (!file) throw notTheFile();
  return file.async("string");
}
