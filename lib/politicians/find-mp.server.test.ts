import { beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import {
  addTestMp,
  addTestPolitician,
  describeWithDatabase,
  useTestDatabase,
  withDatabaseDown,
} from "@/tests/database";
import { findMp } from "./find-mp.server";

/** What postcodes.io gives of where a postcode is when it knows only its constituency. */
const NOWHERE = { latitude: null, longitude: null, admin_district: null };

describeWithDatabase("findMp", () => {
  useTestDatabase();
  beforeEach(() => vi.restoreAllMocks());

  it("finds the MP for a postcode", async () => {
    const id = await addTestPolitician();
    expect(await findMp(" SW1A 1AA ")).toEqual({
      ok: true,
      mp: {
        id,
        name: "Polly Placeholder",
        salutation: "Ms Placeholder",
        constituency: "Cities of London and Westminster",
        email: "polly.placeholder.mp@parliament.uk",
        isTest: false,
        unreachable: false,
      },
      place: { latitude: 51.501009, longitude: -0.141588 },
    });
  });

  it("finds the MP by the constituency's official name, from its code, as postcodes.io spells some differently", async () => {
    await addTestPolitician({ constituency: "Montgomeryshire and Glyndŵr" });
    server.use(
      http.get("https://api.postcodes.io/postcodes/:postcode", () =>
        HttpResponse.json({
          result: {
            ...NOWHERE,
            country: "Wales",
            parliamentary_constituency: "Montgomeryshire and Glyndwr",
            codes: { parliamentary_constituency: "W07000102" },
          },
        }),
      ),
    );
    expect(await findMp("SY21 7JP")).toMatchObject({ ok: true, mp: { constituency: "Montgomeryshire and Glyndŵr" } });
  });

  it("leaves out where the postcode is when postcodes.io doesn't say", async () => {
    await addTestPolitician();
    server.use(
      http.get("https://api.postcodes.io/postcodes/:postcode", () =>
        HttpResponse.json({
          result: {
            ...NOWHERE,
            country: "England",
            parliamentary_constituency: "Cities of London and Westminster",
            codes: { parliamentary_constituency: null },
          },
        }),
      ),
    );
    expect(await findMp("SW1A 1AA")).not.toHaveProperty("place");
  });

  it("finds each test MP from their postcode without asking postcodes.io", async () => {
    server.use(http.all("*", () => HttpResponse.error()));
    expect(await findMp("zz9 9zz")).toEqual({ ok: false, reason: "no-mp" });
    await addTestMp();
    await addTestPolitician({
      airtableId: null,
      name: "Signy McTestface MP",
      constituency: "Signshire",
      testPostcode: "ZZ99ZS",
    });
    expect(await findMp("zz9 9zz")).toMatchObject({
      ok: true,
      mp: { name: "Testy McTestface MP", email: "test-mp@parliament.example" },
      place: { latitude: 51.4995, longitude: -0.1248 },
    });
    expect(await findMp("ZZ99ZS")).toMatchObject({ ok: true, mp: { name: "Signy McTestface MP", isTest: true } });
  });

  it("passes on postcodes.io's failures, and says when no MP sits for the constituency", async () => {
    expect(await findMp("XX1 1XX")).toEqual({ ok: false, reason: "not-found" });
    expect(await findMp("SW1A 1AA")).toEqual({ ok: false, reason: "no-mp" });
  });

  it("fails if the database does", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await withDatabaseDown(() => findMp("SW1A 1AA"))).toEqual({ ok: false, reason: "failed" });
  });
});
