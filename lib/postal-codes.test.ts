import { describe, expect, it } from "vitest";
import { postalCode, postalCodeWords } from "./postal-codes";

describe("postalCode", () => {
  it("keeps a UK postcode as typed, in capitals", () => {
    expect(postalCode(" sw1a 1aa ", "GB")).toBe("SW1A 1AA");
    expect(postalCode("m1", "GB")).toBe("M1");
  });

  it.each([
    ["94103", "94103"],
    [" 94103 ", "94103"],
    ["94103-1234", "94103"],
    ["94103 1234", "94103"],
    ["941031234", "94103"],
  ])("keeps the five digits of the ZIP code %j", (typed, code) => {
    expect(postalCode(typed, "US")).toBe(code);
  });

  it.each(["9410", "941033", "9410a", "SW1A 1AA", "94103-12", ""])("takes %j for no ZIP code", (typed) => {
    expect(postalCode(typed, "US")).toBeNull();
  });
});

describe("postalCodeWords", () => {
  it("writes each country's as it does", () => {
    expect(postalCodeWords("sw1a1aa", "GB")).toBe("SW1A 1AA");
    expect(postalCodeWords("94103", "US")).toBe("94103");
  });
});
