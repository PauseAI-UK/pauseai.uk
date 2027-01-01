import { describe, expect, it } from "vitest";
import { callingCode, isInternational, phoneCountry, phoneNumber, phoneWords, withNumbersRead } from "./phone";
import { PHONE_NUMBERS, US_PHONE_NUMBERS } from "@/tests/phone-numbers";

describe("phoneNumber", () => {
  it.each(PHONE_NUMBERS)("reads %j in the UK as %j", (typed, number) => {
    expect(phoneNumber(typed, "GB")).toBe(number);
  });

  it.each(US_PHONE_NUMBERS)("reads %j in the US as %j", (typed, number) => {
    expect(phoneNumber(typed, "US")).toBe(number);
  });

  it("gives a number already international as it is, whatever the country", () => {
    for (const [, number] of [...PHONE_NUMBERS, ...US_PHONE_NUMBERS]) {
      if (number) expect([phoneNumber(number, "GB"), phoneNumber(number, "US")]).toEqual([number, number]);
    }
  });
});

describe("phoneCountry and callingCode", () => {
  it("knows a country by its code, and what its numbers start with from abroad", () => {
    expect(phoneCountry("NO")).toBe("NO");
    expect(["NO", "GB", "US"].map(callingCode)).toEqual(["+47", "+44", "+1"]);
    expect(phoneNumber("412 34 567", "NO")).toBe("+4741234567");
  });

  it("knows none for a code that's no country's", () => {
    expect(phoneCountry("toString")).toBeNull();
    expect(callingCode("XX")).toBeNull();
  });
});

describe("withNumbersRead", () => {
  it("reads each row's number, leaving out and giving back those it can't, and leaves a row with none without one", () => {
    const { rows, unread } = withNumbersRead(
      [
        { id: 1, phone: "07700 900123" },
        { id: 2, phone: "0770?900123" },
        { id: 3, phone: null },
      ],
      "GB",
    );
    expect(rows).toEqual([
      { id: 1, phone: "+447700900123" },
      { id: 2, phone: null },
      { id: 3, phone: null },
    ]);
    expect(unread).toEqual([{ id: 2, phone: "0770?900123" }]);
  });
});

describe("isInternational", () => {
  it.each(["+447700900000", "+15555550100", "+3531234567"])("takes %s", (number) => {
    expect(isInternational(number)).toBe(true);
  });

  it.each(["07700900000", "447700900000", "+44 7700 900000", "+", "+0447700900000", "+4477009000001234"])(
    "refuses %s",
    (number) => {
      expect(isInternational(number)).toBe(false);
    },
  );
});

describe("phoneWords", () => {
  it.each([
    ["+447700900000", "07700 900000"],
    ["+44 (0)7700 900000", "07700 900000"],
    ["00447700900000", "07700 900000"],
    ["447700900000", "07700 900000"],
    ["07700-900-000", "07700 900000"],
    ["+442079460000", "020 7946 0000"],
    ["02079460000", "020 7946 0000"],
  ])("shows the UK number %s without its country code, in its groups", (number, words) => {
    expect(phoneWords(number, "GB")).toBe(words);
  });

  it.each([
    ["+14155550100", "(415) 555-0100"],
    ["415 555 0100", "(415) 555-0100"],
    ["1-415-555-0100", "(415) 555-0100"],
  ])("shows the US number %s the US's way", (number, words) => {
    expect(phoneWords(number, "US")).toBe(words);
  });

  it.each([
    ["+15555550100", "GB"],
    ["+447700900000", "US"],
  ] as const)("leaves %s, another country's number, as it is in %s", (number, country) => {
    expect(phoneWords(number, country)).toBe(number);
  });

  // The last is the UK's length, in a range the library has no groups for.
  it.each(["+44770090000", "0770090000", "0770?900000", "07700 9001", "+444123456789"])(
    "leaves %s, which it can't read or knows no groups for, as it is",
    (number) => {
      expect(phoneWords(number, "GB")).toBe(number);
    },
  );
});
