import JSZip from "jszip";
import type { Fake } from "../fake";

// GeoNames' postal codes: the US's file, with a few ZIP codes in San
// Francisco and New York, one of them twice, as the real file has a few,
// those of Safe AI Alliance US's fixture supporters (tests/fixtures/staff-data.sql),
// and a forces' post office's, which has no state.

const line = (...fields: (string | number)[]) => fields.join("\t");

const US = [
  line("US", "94102", "San Francisco", "California", "CA", "San Francisco", "075", "", "", 37.7813, -122.4167, 4),
  line("US", "94103", "San Francisco", "California", "CA", "San Francisco", "075", "", "", 37.7725, -122.4147, 4),
  line("US", "94110", "San Francisco", "California", "CA", "San Francisco", "075", "", "", 37.7509, -122.4153, 4),
  line("US", "94612", "Oakland", "California", "CA", "Alameda", "001", "", "", 37.8085, -122.2696, 4),
  line("US", "95816", "Sacramento", "California", "CA", "Sacramento", "067", "", "", 38.5728, -121.4675, 4),
  line("US", "97204", "Portland", "Oregon", "OR", "Multnomah", "051", "", "", 45.5181, -122.6745, 4),
  line("US", "10001", "New York", "New York", "NY", "New York", "061", "", "", 40.7484, -73.9967, 4),
  line("US", "10001", "Empire State", "New York", "NY", "New York", "061", "", "", 40.7484, -73.9857, 4),
  line("US", "09001", "APO AA", "", "", "", "", "", "", 38.1105, 15.6613, ""),
].join("\n");

/** A ZIP archive of one file, as a response's body: made as it's read, as an archive takes a moment to write. */
function archive(name: string, text: string): ReadableStream<Uint8Array> {
  return new ReadableStream({
    async start(controller) {
      controller.enqueue(await new JSZip().file(name, text).generateAsync({ type: "uint8array" }));
      controller.close();
    },
  });
}

export const geonamesFake: Fake = ({ hostname, pathname }) => {
  if (hostname !== "download.geonames.org") return undefined;
  // No other country's file is there, as GeoNames answers for a country it has none for.
  if (pathname !== "/export/zip/US.zip") return new Response("Not found", { status: 404 });
  return new Response(archive("US.txt", US), { headers: { "Content-Type": "application/zip" } });
};
