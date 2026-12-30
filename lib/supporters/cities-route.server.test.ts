import { ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET as atMarchToFreezeAi } from "@/app/(sites)/safeai-us/cities/route";
import { GET as atPauseAiUk } from "@/app/api/march/cities/route";
import { answerCities } from "./cities-route.server";

/** What each site's route answers to `search`, its query. */
function cities(search: string) {
  return answerCities(new NextRequest(`${ALLIANCE_ORIGIN}/cities${search}`));
}

describe("answerCities", () => {
  it("answers with a country's cities that match what's typed, each with what a form shows and sends back, for nothing to keep", async () => {
    const res = cities("?country=DE&q=colo");
    expect(await res.json()).toEqual({
      cities: [{ id: 2886242, name: "Köln", english: "Cologne", region: "North Rhine-Westphalia" }],
    });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const berlin = (await cities("?country=DE&q=Ber").json()) as { cities: { name: string }[] };
    expect(berlin.cities[0].name).toBe("Berlin");
  });

  it("answers with none for nothing typed, no country, or one the list hasn't", async () => {
    for (const search of ["", "?country=DE", "?q=ber", "?country=ZZ&q=ber", "?country=DE&q=%20"]) {
      expect(await cities(search).json()).toEqual({ cities: [] });
    }
  });

  it("reads no more of what's typed than a city's name could be", async () => {
    const cut = (await cities(`?country=DE&q=${"berlin".padEnd(100, " ")}x`).json()) as { cities: { name: string }[] };
    expect(cut.cities[0].name).toBe("Berlin");
    expect(await cities(`?country=DE&q=${"berlin".padEnd(99, " ")}x`).json()).toEqual({ cities: [] });
  });

  it("is what each site's route gives, at March to Freeze AI's /cities and pauseai.uk's /api/march/cities", async () => {
    for (const get of [atMarchToFreezeAi, atPauseAiUk]) {
      const answer = await get(new NextRequest("https://example.org/cities?country=DE&q=colo")).json();
      expect(answer).toEqual(await cities("?country=DE&q=colo").json());
    }
  });
});
