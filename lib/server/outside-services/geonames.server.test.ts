import JSZip from "jszip";
import { expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { readPostalCodes } from "@/lib/supporters/postal-codes";
import { geonamesPostalCodes } from "./geonames.server";

const US = "https://download.geonames.org/export/zip/US.zip";

/** GeoNames answering with `body` for the US's file. */
const answers = (body: ArrayBuffer | string, status = 200) =>
  server.use(http.get(US, () => new HttpResponse(body, { status })));

it("gives the text of the country's file, out of its archive", async () => {
  const codes = readPostalCodes(await geonamesPostalCodes("US"));
  expect(codes.map((each) => each.code)).toEqual([
    "94102",
    "94103",
    "94110",
    "94612",
    "95816",
    "97204",
    "10001",
    "09001",
  ]);
  expect(codes[0]).toEqual({
    code: "94102",
    place: "San Francisco",
    region: "CA",
    latitude: 37.7813,
    longitude: -122.4167,
  });
});

it("fails when GeoNames refuses, has no such country, or sends something that isn't the file", async () => {
  answers("Not found", 404);
  await expect(geonamesPostalCodes("US")).rejects.toMatchObject({ service: "geonames", kind: "not-found" });
  // The fake has only the US's file.
  await expect(geonamesPostalCodes("ZZ")).rejects.toMatchObject({ service: "geonames", kind: "not-found" });
  answers("<html>Down for maintenance</html>");
  await expect(geonamesPostalCodes("US")).rejects.toMatchObject({ service: "geonames", kind: "unreadable" });
  answers(await new JSZip().file("readme.txt", "Nothing else").generateAsync({ type: "arraybuffer" }));
  await expect(geonamesPostalCodes("US")).rejects.toThrow("No US.txt in the archive");
});
