import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

/** What the route answers to `search`, its query. */
function cities(search: string) {
  return GET(new NextRequest(`https://marchtofreezeai.org/cities${search}`));
}

describe("GET /cities at Safe AI Alliance US", () => {
  it("answers with a country's cities that match what's typed, each with what a form shows and sends back, for a browser and a CDN to keep", async () => {
    const res = cities("?country=DE&q=colo");
    expect(await res.json()).toEqual({
      cities: [{ id: 2886242, name: "Köln", english: "Cologne", region: "North Rhine-Westphalia" }],
    });
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600, s-maxage=86400");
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
});
