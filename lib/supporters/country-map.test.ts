import { describe, expect, it } from "vitest";
import { countryMap } from "./country-map";

describe("a country's map", () => {
  it("draws each outline within its map, once", () => {
    for (const country of ["GB", "US"] as const) {
      const map = countryMap(country);
      expect(map.outline).toMatch(/^M[\d.]+,[\d.]+L/);
      expect(countryMap(country)).toBe(map);
      const numbers = map.outline.match(/[\d.]+/g)!.map(Number);
      expect(Math.max(...numbers)).toBeLessThanOrEqual(Math.max(map.width, map.height));
    }
  });

  it("places a UK town where it is, north above south, west left of east", () => {
    const uk = countryMap("GB");
    const london = uk.point(51.507, -0.128)!;
    const edinburgh = uk.point(55.953, -3.188)!;
    const belfast = uk.point(54.597, -5.93)!;
    expect(edinburgh.y).toBeLessThan(london.y);
    expect(belfast.x).toBeLessThan(edinburgh.x);
    for (const point of [london, edinburgh, belfast]) {
      expect(point.x).toBeGreaterThan(0);
      expect(point.x).toBeLessThan(uk.width);
    }
  });

  it("places a US town where it is, Alaska and Hawaii beside the mainland", () => {
    const us = countryMap("US");
    const sanFrancisco = us.point(37.77, -122.42)!;
    const newYork = us.point(40.71, -74.01)!;
    const miami = us.point(25.76, -80.19)!;
    const anchorage = us.point(61.22, -149.9)!;
    const honolulu = us.point(21.31, -157.86)!;
    expect(sanFrancisco.x).toBeLessThan(newYork.x);
    expect(newYork.y).toBeLessThan(miami.y);
    // Both are drawn below the mainland's west, within the map.
    for (const point of [anchorage, honolulu]) {
      expect(point.x).toBeLessThan(newYork.x);
      expect(point.y).toBeGreaterThan(sanFrancisco.y);
    }
  });

  it("leaves off a place outside the country", () => {
    const uk = countryMap("GB");
    expect(uk.point(40.7, -74)).toBeUndefined();
    expect(uk.point(-33.9, 151.2)).toBeUndefined();
    expect(uk.point(48.85, 2.35)).toBeUndefined();
    const us = countryMap("US");
    expect(us.point(51.507, -0.128)).toBeUndefined();
    expect(us.point(48.85, 2.35)).toBeUndefined();
  });
});
