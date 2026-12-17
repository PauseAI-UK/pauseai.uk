import { describe, expect, it } from "vitest";
import { freezeMarch } from "@/lib/content/safeai-us/march";
import { marchFormAsks } from "@/lib/content/march-form";
import { checkMarchRegistration as checkAsked } from "./march-registration";

/** A sign-up checked as PauseAI UK's march's form asks, in the UK. */
const checkMarchRegistration = (input: unknown) => checkAsked(input, marchFormAsks, "GB");

/** A sign-up checked as the March to Freeze AI's form asks, in the US. */
const checkAlliance = (input: unknown) => checkAsked(input, freezeMarch.signup.asks, "US");

const valid = { name: "Testy McTestface", email: "testy@example.org" };
const blank = { phone: null, city: null, postcode: null, consent: false, utmSource: null };

describe("checkMarchRegistration", () => {
  it("takes a name and an email, trimmed, and the optional fields as given", () => {
    const result = checkMarchRegistration({
      name: "  Testy McTestface ",
      email: " testy@example.org ",
      phone: " 07700 900000 ",
      city: "Leeds",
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
        city: "Leeds",
        postcode: "SW1A 0AA",
        consent: true,
        utmSource: "nl",
      },
    });
  });

  it("takes a blank optional field, or one it won't keep, as none, and only true as agreeing", () => {
    expect(checkMarchRegistration({ ...valid, phone: " ", city: "", consent: "on" })).toEqual({
      ok: true,
      registration: { ...valid, ...blank },
    });
    for (const odd of ["x".repeat(101), "Lee\nds", 7]) {
      expect(checkMarchRegistration({ ...valid, city: odd, postcode: odd, utmSource: odd }), String(odd)).toEqual({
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

  it("keeps a ZIP code's five digits, and no city, on a form that must have a postal code and asks no city", () => {
    expect(checkAlliance({ ...valid, city: "San Francisco", postcode: " 94103-1234 ", consent: true })).toEqual({
      ok: true,
      registration: { ...valid, ...blank, postcode: "94103", consent: true },
    });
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
