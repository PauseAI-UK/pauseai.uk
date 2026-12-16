import { expect, it } from "vitest";
import { isOfficialName } from "@/lib/politicians/constituencies";
import { binOf, HEXED_CONSTITUENCIES, hexCentre, hexPoints, mapBox } from "./hex-map";

it("draws every constituency, by its official name", () => {
  expect(HEXED_CONSTITUENCIES).toHaveLength(650);
  expect(HEXED_CONSTITUENCIES.filter((name) => !isOfficialName(name))).toEqual([]);
});

it("sets each odd row half a hexagon right, and puts the north at the top", () => {
  const width = Math.sqrt(3);
  expect(hexCentre(2, 0)).toEqual({ x: 2 * width, y: -0 });
  expect(hexCentre(2, 1).x).toBeCloseTo(2.5 * width);
  expect(hexCentre(2, -1).x).toBeCloseTo(2.5 * width);
  expect(hexCentre(0, 2).y).toBeLessThan(hexCentre(0, 1).y);
  expect(hexPoints(0, 0).split(" ")).toHaveLength(6);
});

it("finds a constituency's hexagon, and none for a name it hasn't", () => {
  const box = mapBox();
  expect(box.hexes).toHaveLength(HEXED_CONSTITUENCIES.length);
  expect(box.at("Aberdeen North")).toEqual([52, -3]);
  expect(box.at("Testshire")).toBeUndefined();
  expect(box.width).toBeGreaterThan(0);
});

it("bins letters as the legend does", () => {
  expect([0, 1, 2, 4, 5, 9, 10, 500].map(binOf)).toEqual(["none", "one", "few", "few", "some", "some", "many", "many"]);
});
