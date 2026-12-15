import { describe, expect, it } from "vitest";
import { asksForPostalCode, postalCode, postalCodeFromSpreadsheet, postalCodeWords } from "./postal-codes";

describe("postalCode", () => {
  it("keeps a UK postcode as typed, in capitals", () => {
    expect(postalCode(" sw1a 1aa ", "GB")).toBe("SW1A 1AA");
    expect(postalCode("m1", "GB")).toBe("M1");
    expect(postalCode("se154qq", "GB")).toBe("SE154QQ");
  });

  it.each(["94103", "London", "SE15 4", "SE15 4QQQ", ""])("takes %j for no UK postcode", (typed) => {
    expect(postalCode(typed, "GB")).toBeNull();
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

describe("postalCodeFromSpreadsheet", () => {
  it.each([
    ["2139", "02139"],
    ["501", "00501"],
    ["2139-1234", "02139"],
    ["94103", "94103"],
    ["94103-1234", "94103"],
  ])("puts back the leading zeros a spreadsheet dropped from %j: %j", (typed, kept) => {
    expect(postalCodeFromSpreadsheet(typed, "US")).toBe(kept);
  });

  it.each(["21", "123", "500", "941033", "2139a", "SW1A 1AA", ""])("takes %j for no ZIP code", (typed) => {
    expect(postalCodeFromSpreadsheet(typed, "US")).toBeNull();
  });

  it("keeps a UK postcode as postalCode() does, and takes a ZIP code for none", () => {
    expect(postalCodeFromSpreadsheet(" se15 4qq ", "GB")).toBe("SE15 4QQ");
    expect(postalCodeFromSpreadsheet("94103", "GB")).toBeNull();
  });
});

describe("postalCodeWords", () => {
  it("writes each country's as it does", () => {
    expect(postalCodeWords("sw1a1aa", "GB")).toBe("SW1A 1AA");
    expect(postalCodeWords("94103", "US")).toBe("94103");
  });
});

describe("asksForPostalCode", () => {
  it("knows a question asking for one by the country's words for it, in any case", () => {
    expect(asksForPostalCode("What's your POSTCODE?", "GB")).toBe(true);
    expect(asksForPostalCode("ZIP code", "GB")).toBe(false);
    expect(asksForPostalCode("Your zip", "US")).toBe(true);
    expect(asksForPostalCode("Postal code", "US")).toBe(true);
    expect(asksForPostalCode("Postcode", "US")).toBe(false);
  });
});
