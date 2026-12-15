import { describe, expect, it } from "vitest";
import { inRun } from "@/lib/server/run-store.server";
import { postcodesProblems } from "./postcodes-copy";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import {
  constituencyForPostcode,
  placeFor,
  placeForOutcode,
  placeForPostcode,
  placeNamed,
  placesForPostcodes,
} from "./postcodes.server";

const POSTCODES = "https://api.postcodes.io/postcodes/:postcode";
const OUTCODES = "https://api.postcodes.io/outcodes/:outcode";

describe("constituencyForPostcode", () => {
  it("finds the constituency, and where the postcode is", async () => {
    expect(await constituencyForPostcode("SW1A 1AA")).toEqual({
      ok: true,
      constituency: { name: "Cities of London and Westminster", code: "E14001172" },
      place: { latitude: 51.501009, longitude: -0.141588 },
    });
  });

  it("leaves out where the postcode is if postcodes.io doesn't say", async () => {
    for (const where of [{}, { latitude: null, longitude: null }, { latitude: 51.5 }]) {
      server.use(
        http.get(POSTCODES, () => HttpResponse.json({ result: { parliamentary_constituency: "Somewhere", ...where } })),
      );
      expect(await constituencyForPostcode("AB1 2CD")).toEqual({ ok: true, constituency: { name: "Somewhere" } });
    }
  });

  it("gives the constituency's name as postcodes.io spells it, with its code", async () => {
    server.use(
      http.get(POSTCODES, () =>
        HttpResponse.json({
          result: {
            parliamentary_constituency: "Montgomeryshire and Glyndwr",
            codes: { parliamentary_constituency: "W07000102" },
          },
        }),
      ),
    );
    expect(await constituencyForPostcode("SY21 7JP")).toEqual({
      ok: true,
      constituency: { name: "Montgomeryshire and Glyndwr", code: "W07000102" },
    });
  });

  it("gives the name alone if the code is missing", async () => {
    for (const codes of [undefined, {}, { parliamentary_constituency: 7 }]) {
      server.use(
        http.get(POSTCODES, () => HttpResponse.json({ result: { parliamentary_constituency: "Somewhere", codes } })),
      );
      expect(await constituencyForPostcode("AB1 2CD")).toEqual({ ok: true, constituency: { name: "Somewhere" } });
    }
  });

  it("says when the postcode doesn't exist", async () => {
    expect(await constituencyForPostcode("XX1 1XX")).toEqual({ ok: false, reason: "not-found" });
  });

  it("says when the postcode has no constituency", async () => {
    server.use(http.get(POSTCODES, () => HttpResponse.json({ result: { parliamentary_constituency: null } })));
    expect(await constituencyForPostcode("GY1 1AA")).toEqual({ ok: false, reason: "no-constituency" });
    server.use(http.get(POSTCODES, () => HttpResponse.json({})));
    expect(await constituencyForPostcode("GY1 1AA")).toEqual({ ok: false, reason: "no-constituency" });
  });

  it("fails on a server error or a network error, and reports each", async () => {
    const looked = () =>
      inRun(async (run) => ({
        result: await constituencyForPostcode("SW1A 1AA"),
        reported: run.problems.map((problem) => problem.code),
      }));
    const failed = { result: { ok: false, reason: "failed" }, reported: [postcodesProblems.postcodesDown().code] };
    server.use(http.get(POSTCODES, () => new HttpResponse(null, { status: 500 })));
    expect(await looked()).toEqual(failed);
    server.use(http.get(POSTCODES, () => HttpResponse.error()));
    expect(await looked()).toEqual(failed);
  });
});

describe("placeForPostcode", () => {
  it("finds where a postcode is, and names its district", async () => {
    expect(await placeForPostcode(" SW1A 1AA ")).toEqual({
      ok: true,
      place: { latitude: 51.501009, longitude: -0.141588 },
      name: "Westminster",
    });
  });

  it("finds where an outcode is, naming the first district it reaches into", async () => {
    expect(await placeForPostcode("m1")).toEqual({
      ok: true,
      place: { latitude: 53.4794, longitude: -2.2353 },
      name: "Manchester",
    });
  });

  it("names the place by the postcode as typed, without a district", async () => {
    for (const district of [undefined, "", [], [""], 7]) {
      server.use(
        http.get(POSTCODES, () =>
          HttpResponse.json({ result: { latitude: 51.5, longitude: -0.1, admin_district: district } }),
        ),
      );
      expect(await placeForPostcode("ab1 2cd")).toEqual({
        ok: true,
        place: { latitude: 51.5, longitude: -0.1 },
        name: "AB1 2CD",
      });
    }
  });

  it("says when neither a postcode nor an outcode is found", async () => {
    expect(await placeForPostcode("ZZ1 1ZZ")).toEqual({ ok: false, reason: "not-found" });
  });

  it("says it's not found when postcodes.io doesn't say where it is", async () => {
    server.use(
      http.get(POSTCODES, () => new HttpResponse(null, { status: 404 })),
      http.get(OUTCODES, () => HttpResponse.json({ result: { latitude: null } })),
    );
    expect(await placeForPostcode("AB1")).toEqual({ ok: false, reason: "not-found" });
    server.use(http.get(OUTCODES, () => HttpResponse.json({})));
    expect(await placeForPostcode("AB1")).toEqual({ ok: false, reason: "not-found" });
  });

  it("fails on a server error or a network error, for a postcode or an outcode, and reports each", async () => {
    const looked = (code: string) =>
      inRun(async (run) => ({
        result: await placeForPostcode(code),
        reported: run.problems.map((problem) => problem.code),
      }));
    const failed = { result: { ok: false, reason: "failed" }, reported: [postcodesProblems.postcodesDown().code] };
    server.use(http.get(POSTCODES, () => new HttpResponse(null, { status: 500 })));
    expect(await looked("SW1A 1AA")).toEqual(failed);
    server.use(
      http.get(POSTCODES, () => new HttpResponse(null, { status: 404 })),
      http.get(OUTCODES, () => new HttpResponse(null, { status: 502 })),
    );
    expect(await looked("M1")).toEqual(failed);
    server.use(http.get(OUTCODES, () => HttpResponse.error()));
    expect(await looked("M1")).toEqual(failed);
  });
});

describe("placesForPostcodes", () => {
  const BULK = "https://api.postcodes.io/postcodes";

  it("places each postcode at once, null for one it doesn't know", async () => {
    const found = await placesForPostcodes(["M1 1AE", "ZZ99ZZ"]);
    expect(found.get("M1 1AE")).toEqual({
      latitude: 53.4794,
      longitude: -2.2353,
      place: "Manchester",
      region: "england",
      constituency: { name: "Manchester Central", code: "E14001352" },
    });
    expect(found.get("ZZ99ZZ")).toBeNull();
  });

  it("names a nation outside the four as none, a place with no council area by the postcode, and none with no point", async () => {
    server.use(
      http.post(BULK, () =>
        HttpResponse.json({
          result: [
            { query: "IM1 1AA", result: { latitude: 54.15, longitude: -4.48, country: "Isle of Man" } },
            { query: "X1", result: { latitude: null, longitude: -1 } },
            {
              query: "X2",
              result: {
                latitude: 51,
                longitude: -1,
                admin_district: "Somewhere",
                country: 7,
                parliamentary_constituency: "Somewhere North",
              },
            },
          ],
        }),
      ),
    );
    const found = await placesForPostcodes(["IM1 1AA", "X1", "X2"]);
    expect(found.get("IM1 1AA")).toEqual({
      latitude: 54.15,
      longitude: -4.48,
      place: "IM1 1AA",
      region: null,
      constituency: null,
    });
    expect(found.get("X1")).toBeNull();
    // A constituency postcodes.io gives no code for is its name alone.
    expect(found.get("X2")).toMatchObject({
      place: "Somewhere",
      region: null,
      constituency: { name: "Somewhere North" },
    });
  });

  it("throws when postcodes.io fails", async () => {
    server.use(http.post(BULK, () => new HttpResponse(null, { status: 500 })));
    await expect(placesForPostcodes(["M1 1AE"])).rejects.toThrow("postcodes.io answered 500");
  });
});

describe("placeNamed", () => {
  const PLACES = "https://api.postcodes.io/places";

  it("finds a town by name, and nothing for a name it doesn't know", async () => {
    expect(await placeNamed("Cardiff")).toEqual({
      latitude: 51.4816,
      longitude: -3.1791,
      place: "Cardiff",
      region: "wales",
    });
    expect(await placeNamed("Atlantis")).toBeNull();
  });

  it("takes a town over a village of the same name, else the first of any kind", async () => {
    const village = { name_1: "Newport", local_type: "Village", latitude: 57, longitude: -3, country: "Scotland" };
    const town = { name_1: "Newport", local_type: "Town", latitude: 51.58, longitude: -3, country: "Wales" };
    server.use(http.get(PLACES, () => HttpResponse.json({ result: [village, town] })));
    expect(await placeNamed("Newport")).toMatchObject({ region: "wales" });
    server.use(http.get(PLACES, () => HttpResponse.json({ result: [village] })));
    expect(await placeNamed("Newport")).toMatchObject({ region: "scotland" });
  });

  it("finds nothing with no point or no results, and throws when postcodes.io fails", async () => {
    server.use(http.get(PLACES, () => HttpResponse.json({ result: [{ name_1: "Nowhere", latitude: null }] })));
    expect(await placeNamed("Nowhere")).toBeNull();
    server.use(http.get(PLACES, () => HttpResponse.json({ result: null })));
    expect(await placeNamed("Nowhere")).toBeNull();
    server.use(http.get(PLACES, () => new HttpResponse(null, { status: 503 })));
    await expect(placeNamed("Leeds")).rejects.toThrow("postcodes.io answered 503");
  });
});

describe("placeFor", () => {
  it("places a postcode, the first half of one, or a town", async () => {
    expect(await placeFor("SW1A 1AA")).toEqual({
      latitude: 51.501009,
      longitude: -0.141588,
      place: "Westminster",
      region: null,
    });
    expect(await placeFor("M1")).toMatchObject({ place: "Manchester" });
    expect(await placeFor(" Leeds ")).toMatchObject({ place: "Leeds", region: "england" });
    expect(await placeFor("Atlantis")).toBeNull();
  });

  it("says when postcodes.io couldn't be asked", async () => {
    server.use(http.get(POSTCODES, () => new HttpResponse(null, { status: 500 })));
    expect(await placeFor("SW1A 1AA")).toBe("failed");
    server.use(
      http.get(POSTCODES, () => new HttpResponse(null, { status: 404 })),
      http.get(OUTCODES, () => new HttpResponse(null, { status: 404 })),
      http.get("https://api.postcodes.io/places", () => new HttpResponse(null, { status: 500 })),
    );
    expect(await placeFor("Leeds")).toBe("failed");
  });
});

describe("placeForOutcode", () => {
  it("gives the middle of a postcode's first half, its first district and nation, and no constituency", async () => {
    server.use(
      http.get(OUTCODES, () =>
        HttpResponse.json({
          result: {
            latitude: 51.47,
            longitude: -0.06,
            admin_district: ["Southwark", "Lewisham"],
            country: ["England"],
          },
        }),
      ),
    );
    expect(await placeForOutcode("SE15")).toEqual({
      latitude: 51.47,
      longitude: -0.06,
      place: "Southwark",
      region: "england",
      constituency: null,
    });
  });

  it("names the place after the code without a district", async () => {
    server.use(http.get(OUTCODES, () => HttpResponse.json({ result: { latitude: 1, longitude: 2 } })));
    expect(await placeForOutcode("AB1")).toMatchObject({ place: "AB1", region: null });
  });

  it("is null for one it doesn't know, or that has no point", async () => {
    server.use(http.get(OUTCODES, () => new HttpResponse(null, { status: 404 })));
    expect(await placeForOutcode("ZZ1")).toBeNull();
    for (const result of [null, { latitude: 1 }, { longitude: 1 }]) {
      server.use(http.get(OUTCODES, () => HttpResponse.json({ result })));
      expect(await placeForOutcode("ZZ1")).toBeNull();
    }
  });

  it("throws if the request fails", async () => {
    server.use(http.get(OUTCODES, () => new HttpResponse(null, { status: 500 })));
    await expect(placeForOutcode("SE15")).rejects.toThrow("postcodes.io answered 500");
  });
});
