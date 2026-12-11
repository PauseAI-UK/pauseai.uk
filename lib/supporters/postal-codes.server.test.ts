import { expect, it } from "vitest";
import { PAUSEAI_UK_ORGANISATION, TREATY_ORGANISATION } from "@/lib/organisations";
import { query, transaction } from "@/lib/server/db.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { inPostalCodeList, placeInPostalCodeList, storePostalCodes } from "./postal-codes.server";

const SF = { code: "94103", place: "San Francisco", region: "CA", latitude: 37.7725, longitude: -122.4147 };
const NY = { code: "10001", place: "New York", region: "NY", latitude: 40.7484, longitude: -73.9967 };
const APO = { code: "09001", place: "APO AA", region: null, latitude: 38.1105, longitude: 15.6613 };

const store = (codes: Parameters<typeof storePostalCodes>[0]) => transaction((db) => storePostalCodes(codes, db));

const listed = () =>
  query(
    `SELECT postcode AS code, place, country AS region, latitude, longitude FROM postcode_places ORDER BY postcode`,
  );

describeWithDatabase("an organisation's list of postal codes", () => {
  useTestDatabase();

  it("takes any code while the list is empty, and only its own once it has any", async () => {
    expect(await inPostalCodeList("94103")).toBe(true);
    await store([SF]);
    expect(await inPostalCodeList("94103")).toBe(true);
    expect(await inPostalCodeList("00000")).toBe(false);
  });

  it("finds where a code typed its country's way is, as the Near filter does, and nothing for one it hasn't or that isn't one", async () => {
    await store([SF, NY]);
    expect(await placeInPostalCodeList(" 94103 ", "US")).toEqual({
      latitude: 37.7725,
      longitude: -122.4147,
      place: "San Francisco",
      country: "CA",
    });
    expect(await placeInPostalCodeList("94110", "US")).toBeNull();
    expect(await placeInPostalCodeList("San Francisco", "US")).toBeNull();
  });

  it("adds each new code, updates one whose place or position changed, and keeps one the new list hasn't", async () => {
    expect(await store([SF, NY, APO])).toEqual({ added: 3, changed: 0 });
    expect(await listed()).toEqual([APO, NY, SF]);
    // The same again changes nothing.
    expect(await store([SF, NY, APO])).toEqual({ added: 0, changed: 0 });
    const moved = { ...SF, latitude: 37.78 };
    const renamed = { ...APO, place: "APO", region: "AA" };
    const fresh = { code: "94110", place: "San Francisco", region: "CA", latitude: 37.7509, longitude: -122.4153 };
    expect(await store([moved, renamed, fresh])).toEqual({ added: 1, changed: 2 });
    expect(await listed()).toEqual([renamed, NY, moved, fresh]);
  });

  it("keeps each organisation's list its own", async () => {
    await inOrganisation(TREATY_ORGANISATION, () => store([SF]));
    // PauseAI UK's is still empty, so it takes anything.
    expect(await inOrganisation(PAUSEAI_UK_ORGANISATION, () => inPostalCodeList("00000"))).toBe(true);
    expect(await inOrganisation(TREATY_ORGANISATION, () => inPostalCodeList("00000"))).toBe(false);
  });
});
