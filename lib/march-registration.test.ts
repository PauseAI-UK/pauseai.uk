import { describe, expect, it } from "vitest";
import { FREEZE_SIGNUPS } from "@/lib/events/freeze-signups";
import { marchFormAsks } from "@/lib/content/march-form";
import {
  asksOfMarch,
  asksPostcode,
  checkMarchRegistration as checkAsked,
  mustBeListed,
  mustHavePostcode,
} from "./march-registration";

/** A sign-up checked as PauseAI UK's march's form asks, in the UK. */
const checkMarchRegistration = (input: unknown) => checkAsked(input, asks, "GB");

/** A sign-up checked as the March to Freeze AI's form asks of someone in any other country: their city, and no number or postal code. */
const checkCity = (input: unknown) => checkAsked(input, FREEZE_SIGNUPS["elsewhere-world"].asks, "US");

/** A sign-up checked as the March to Freeze AI's form asks of someone in the US signing up for no march, a ZIP code it must have. */
const checkAlliance = (input: unknown) => checkAsked(input, FREEZE_SIGNUPS["elsewhere-us"].asks, "US");

/** What PauseAI UK's march's form asks, each part said, for one that asks something else of a postcode. */
const asks = asksOfMarch(marchFormAsks);

const valid = { name: "Testy McTestface", email: "testy@example.org" };
const blank = { phone: null, postcode: null, city: null, consent: false, utmSource: null };

describe("checkMarchRegistration", () => {
  it("takes a name and an email, trimmed, and the optional fields as given", () => {
    const result = checkMarchRegistration({
      name: "  Testy McTestface ",
      email: " testy@example.org ",
      phone: " 07700 900000 ",
      postcode: "sw1a 0aa",
      consent: true,
      utmSource: "nl",
      website: "",
    });
    expect(result).toEqual({
      ok: true,
      registration: {
        ...valid,
        phone: "+447700900000",
        postcode: "SW1A 0AA",
        city: null,
        consent: true,
        utmSource: "nl",
      },
    });
  });

  it("takes a blank optional field, or one it won't keep, as none, and only true as agreeing", () => {
    expect(checkMarchRegistration({ ...valid, phone: " ", postcode: "", consent: "on" })).toEqual({
      ok: true,
      registration: { ...valid, ...blank },
    });
    for (const odd of ["x".repeat(101), "Lee\nds", 7]) {
      expect(checkMarchRegistration({ ...valid, postcode: odd, utmSource: odd }), String(odd)).toEqual({
        ok: true,
        registration: { ...valid, ...blank },
      });
    }
  });

  it("asks for each field that's missing", () => {
    expect(checkMarchRegistration({ name: " ", email: "" })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { name: "missing", email: "missing" },
    });
  });

  it("treats anything but an object of strings as missing", () => {
    expect(checkMarchRegistration(null).ok).toBe(false);
    expect(checkMarchRegistration({ name: [], email: {} }).ok).toBe(false);
  });

  it("refuses a name that's too long or has control characters in it", () => {
    for (const name of ["x".repeat(101), "Testy\nMcTestface"]) {
      expect(checkMarchRegistration({ ...valid, name }), name).toEqual({
        ok: false,
        reason: "invalid",
        fields: { name: "check" },
      });
    }
  });

  it("refuses a phone number it can't read in international format, saying how to write one", () => {
    for (const phone of ["07700 9000", "0770?900000", "+", "call me", 7]) {
      expect(checkMarchRegistration({ ...valid, phone }), String(phone)).toEqual(
        phone === 7
          ? { ok: true, registration: { ...valid, ...blank } }
          : { ok: false, reason: "invalid", fields: { phone: "invalid" } },
      );
    }
  });

  it("refuses an email that isn't one", () => {
    for (const email of [
      "testy",
      "testy@example",
      "tes ty@example.org",
      "a@b@c.org",
      `${"a".repeat(250)}@x.org`,
      "te\u0007sty@example.org",
    ]) {
      expect(checkMarchRegistration({ ...valid, email }), email).toEqual({
        ok: false,
        reason: "invalid",
        fields: { email: "invalid" },
      });
    }
  });

  it("reads a phone number with no country code as one of the country's", () => {
    expect(checkMarchRegistration({ ...valid, phone: "07700 900000" })).toMatchObject({
      registration: { phone: "+447700900000" },
    });
    expect(checkAlliance({ ...valid, phone: "(415) 555-0100", postcode: "94103" })).toMatchObject({
      registration: { phone: "+14155550100" },
    });
    expect(checkAlliance({ ...valid, phone: "07700 900000", postcode: "94103" })).toMatchObject({
      fields: { phone: "invalid" },
    });
  });

  it("reads a phone number as one of the country the form says it's from, unless it has a country code of its own", () => {
    const from = (phoneCountry: unknown, phone: string) =>
      checkAlliance({ ...valid, postcode: "94103", phoneCountry, phone });
    for (const phone of ["412 34 567", "+47 412 34 567", "0047 412 34 567", "4741234567"])
      expect(from("NO", phone), phone).toMatchObject({ registration: { phone: "+4741234567" } });
    expect(from("NO", "+44 7700 900000")).toMatchObject({ registration: { phone: "+447700900000" } });
    expect(from("NO", "412 34")).toMatchObject({ fields: { phone: "invalid" } });
    // One that's no country's is left out, and the number read as the organisation's country's.
    for (const odd of ["XX", 7, undefined])
      expect(from(odd, "(415) 555-0100")).toMatchObject({ registration: { phone: "+14155550100" } });
  });

  it("keeps a ZIP code's five digits, and no city, which a form that asks a ZIP code doesn't ask", () => {
    expect(checkAlliance({ ...valid, country: "US", city: 5391959, postcode: " 94103-1234 ", consent: true })).toEqual({
      ok: true,
      registration: { ...valid, ...blank, postcode: "94103", consent: true },
    });
  });

  it("says whether a form asks a postal code, has to have one, and whether it must be one of the list's", () => {
    const each = ["none", "optional", "required", "listed"] as const;
    expect(each.map((postcode) => asksPostcode({ postcode }))).toEqual([false, true, true, true]);
    expect(each.map((postcode) => mustHavePostcode({ postcode }))).toEqual([false, false, true, true]);
    expect(each.map((postcode) => mustBeListed({ postcode }))).toEqual([false, false, false, true]);
  });

  it("says each part of what a march's own page's form asks: a phone number, and no city", () => {
    expect(asksOfMarch({ postcode: "optional", consent: "texts" })).toEqual({
      phone: true,
      postcode: "optional",
      city: false,
      consent: "texts",
    });
  });

  it("takes the city picked on a form that asks one, by its id and the country it's said to be in, and reads no number or postal code it doesn't ask", () => {
    const lena = { name: "Lena Meyer", email: "lena.meyer@example.com" };
    // It has no box, so a tick sent isn't read either.
    expect(
      checkCity({ ...lena, country: " DE ", city: 2950159, phone: "not a number", postcode: "10115", consent: true }),
    ).toEqual({
      ok: true,
      registration: { ...lena, ...blank, city: { id: 2950159, country: "DE" } },
    });
  });

  it("asks for a city where the form must have one: an id, with its country", () => {
    const lena = { name: "Lena Meyer", email: "lena.meyer@example.com" };
    for (const sent of [
      {},
      { country: "DE" },
      { city: 2950159 },
      { country: "DE", city: "Berlin" },
      { country: "DE", city: 1.5 },
    ]) {
      expect(checkCity({ ...lena, ...sent }), JSON.stringify(sent)).toEqual({
        ok: false,
        reason: "invalid",
        fields: { city: "missing" },
      });
    }
  });

  it("asks a form that must have a postcode, with no list to find it in, for one with a postcode's shape", () => {
    const check = (postcode: unknown) => checkAsked({ ...valid, postcode }, { ...asks, postcode: "required" }, "GB");
    expect(check("m1 1ae")).toEqual({ ok: true, registration: { ...valid, ...blank, postcode: "M1 1AE" } });
    expect(check(" ")).toEqual({ ok: false, reason: "invalid", fields: { postcode: "missing" } });
    expect(check("94103")).toEqual({ ok: false, reason: "invalid", fields: { postcode: "invalid" } });
  });

  it("asks for a postal code where the form must have one, and refuses one that isn't the country's", () => {
    for (const postcode of [undefined, "", "  "]) {
      expect(checkAlliance({ ...valid, postcode }), String(postcode)).toEqual({
        ok: false,
        reason: "invalid",
        fields: { postcode: "missing" },
      });
    }
    for (const postcode of ["9410", "SW1A 1AA", "x".repeat(101)]) {
      expect(checkAlliance({ ...valid, postcode }), postcode).toEqual({
        ok: false,
        reason: "invalid",
        fields: { postcode: "invalid" },
      });
    }
  });
});
