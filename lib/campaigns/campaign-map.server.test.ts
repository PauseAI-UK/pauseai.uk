import { expect, it } from "vitest";
import { addTestLetter, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { campaignMap } from "./campaign-map.server";

const NONE = { byConstituency: new Map<string, number>(), total: 0 };
const seat = (map: Awaited<ReturnType<typeof campaignMap>>, constituency: string) =>
  map.seats.find((s) => s.constituency === constituency)!;

describeWithDatabase("the map on a campaign's page", () => {
  useTestDatabase();

  it("counts every campaign's letters to each constituency's MP, past MPs' too, but not test MPs' or letters never sent", async () => {
    const now = await addTestPolitician({ constituency: "Leeds Central and Headingley", party: "Labour" });
    const before = await addTestPolitician({
      airtableId: null,
      constituency: "Leeds Central and Headingley",
      status: "left_office",
    });
    const test = await addTestPolitician({
      airtableId: null,
      constituency: "Leeds Central and Headingley",
      testPostcode: "ZZ99ZZ",
    });
    const lord = await addTestPolitician({
      airtableId: null,
      constituency: "Leeds Central and Headingley",
      house: "lords",
    });
    await addTestLetter({ politicianId: now, campaign: "regulate-letter-pm" });
    await addTestLetter({ politicianId: now, campaign: "pause-superintelligence" });
    await addTestLetter({ politicianId: before, campaign: "support-sobel-bill" });
    await addTestLetter({ politicianId: now, campaign: "pause-superintelligence", status: "not_sent" });
    await addTestLetter({ politicianId: test, campaign: "pause-superintelligence" });
    await addTestLetter({ politicianId: lord, campaign: "pause-superintelligence" });
    const map = await campaignMap(NONE);
    expect(map.seats).toHaveLength(650);
    expect(seat(map, "Leeds Central and Headingley")).toEqual({
      constituency: "Leeds Central and Headingley",
      mp: "Polly Placeholder",
      party: "Labour",
      letters: 3,
      lobbying: 0,
    });
    expect(map.letters).toBe(3);
  });

  it("says a constituency with no MP has none, and one with no party has none", async () => {
    await addTestPolitician({ constituency: "Bristol Central", party: "" });
    const map = await campaignMap(NONE);
    expect(seat(map, "Bristol Central")).toMatchObject({ mp: "Polly Placeholder", party: null, letters: 0 });
    expect(seat(map, "Ipswich")).toMatchObject({ mp: null, party: null });
  });

  it("puts each constituency's lobbyists on it, and gives everyone coming in all", async () => {
    const map = await campaignMap({ byConstituency: new Map([["Ipswich", 3]]), total: 5 });
    expect(seat(map, "Ipswich").lobbying).toBe(3);
    expect(map.lobbying).toBe(5);
  });
});
