import { describe, expect, it } from "vitest";
import { readPostalCodes } from "./postal-codes";

const line = (...fields: (string | number)[]) => fields.join("\t");

describe("readPostalCodes", () => {
  it("reads each line's code, place, region and position", () => {
    const file = [
      line("US", "94103", "San Francisco", "California", "CA", "San Francisco", "075", "", "", 37.7725, -122.4147, 4),
      line("US", "10001", "New York", "New York", "NY", "New York", "061", "", "", 40.7484, -73.9967, 4),
      "",
    ].join("\n");
    expect(readPostalCodes(file)).toEqual([
      { code: "94103", place: "San Francisco", region: "CA", latitude: 37.7725, longitude: -122.4147 },
      { code: "10001", place: "New York", region: "NY", latitude: 40.7484, longitude: -73.9967 },
    ]);
  });

  it("takes a code with no region, such as a forces' post office's, as in none", () => {
    expect(readPostalCodes(line("US", "09001", "APO AA", "", "", "", "", "", "", 38.1105, 15.6613, ""))).toEqual([
      { code: "09001", place: "APO AA", region: null, latitude: 38.1105, longitude: 15.6613 },
    ]);
  });

  it("gives a code as it's kept, without the space some countries write in theirs, in capitals", () => {
    const file = [
      line("SE", "624 66", "Fårö", "Gotland", "I", "", "", "", "", 57.9, 19.1, 4),
      line("CA", "k1a", "Ottawa", "Ontario", "ON", "", "", "", "", 45.4, -75.7, 4),
    ].join("\n");
    expect(readPostalCodes(file).map((each) => each.code)).toEqual(["62466", "K1A"]);
  });

  it("keeps the first place of a code the file has twice", () => {
    const file = [
      line("US", "94103", "San Francisco", "California", "CA", "", "", "", "", 37.7725, -122.4147, 4),
      line("US", "94103", "Elsewhere", "California", "CA", "", "", "", "", 1, 2, 4),
    ].join("\n");
    expect(readPostalCodes(file).map((each) => each.place)).toEqual(["San Francisco"]);
  });

  it("leaves out a line with no code, or no position", () => {
    const file = [
      line("US", "", "Nowhere", "", "", "", "", "", "", 1, 2, 4),
      line("US", "94103", "San Francisco", "California", "CA", "", "", "", "", "", -122.4147, 4),
      line("US", "94104", "San Francisco", "California", "CA", "", "", "", "", 37.79, "west", 4),
      line("US", "94105", "San Francisco"),
      "not a line of the file",
    ].join("\n");
    expect(readPostalCodes(file)).toEqual([]);
  });
});
