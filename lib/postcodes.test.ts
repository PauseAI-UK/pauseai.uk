import { describe, expect, it } from "vitest";
import { displayPostcode, isOutcode, normalisePostcode } from "./postcodes";

describe("postcodes", () => {
  it("compares postcodes without spaces or case", () => {
    expect(normalisePostcode(" sw1a  1aa ")).toBe("SW1A1AA");
    expect(displayPostcode(" sw1a  1aa ")).toBe("SW1A 1AA");
    expect(displayPostcode("M11AE")).toBe("M1 1AE");
    expect(displayPostcode("ab1")).toBe("AB1");
  });
});

describe("isOutcode", () => {
  it("knows a postcode's first half from a whole one", () => {
    for (const code of ["SE15", "se15", "M1", "EC1A"]) expect(isOutcode(code)).toBe(true);
    for (const code of ["SE15 1AA", "SE151AA", "London", ""]) expect(isOutcode(code)).toBe(false);
  });
});
