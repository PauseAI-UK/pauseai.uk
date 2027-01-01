// Checking what the march sign-up form sends (app/api/march/register/route.ts).
// It runs on the server, where it counts: the browser's `required` and
// type="email" are only a convenience, and the route can be posted to
// directly. Each march's form says what it asks (MarchFormAsks), as does
// each sign-up the March to Freeze AI's form makes (SignupAsks), and its
// organisation's country how a phone number and a postal code are read.
import type { SpamReason } from "@/lib/content/spam-check";
import { CONTROL_CHARS, emailWrong, nameWrong } from "@/lib/form-fields";
import type { Refused, RefusedFields } from "@/lib/form-result";
import type { Country } from "@/lib/organisations";
import { phoneCountry, phoneNumber, type PhoneNumber } from "@/lib/phone";
import { postalCode } from "@/lib/postal-codes";

/** What a march's form asks, beyond a name, an email and a phone number, which every march's does. */
export type MarchFormAsks = {
  /**
   * Whether it has to have a postal code: "optional"; "required", one
   * that must be given, and be one of its country's by its shape; or
   * "listed", one that must also be in the organisation's list of its
   * country's codes, once that's loaded
   * (lib/supporters/postal-codes.server.ts), for a country that has such a
   * list.
   */
  postcode: "optional" | "required" | "listed";
  /**
   * What its tick box is a yes to, which is where it sits: "updates" by
   * email and text, at the form's foot, or "texts" alone, under the phone
   * number. What a yes means to the consent rules is the form's row of the
   * `forms` table.
   */
  consent: "updates" | "texts";
};

/**
 * What a form that takes a sign-up asks, beyond a name and an email, each
 * part said: a march's own page's form (MarchFormAsks), which always asks
 * a phone number and never a city, or the March to Freeze AI's, for any
 * sign-up it makes (lib/events/freeze-signups.ts).
 */
export type SignupAsks = {
  /** Whether it asks a phone number, which it needn't be given. */
  phone: boolean;
  /** Whether it has to have a postal code, as a march's form says (MarchFormAsks), or "none" for one that asks for none. */
  postcode: MarchFormAsks["postcode"] | "none";
  /**
   * Whether it asks their country and their city in it, picked from the
   * list of the world's cities (lib/supporters/cities.ts), which it then
   * has to have: for someone in a country whose postal codes the site
   * can't place.
   */
  city: boolean;
  /**
   * What its tick box is a yes to, as a march's form says (MarchFormAsks),
   * or "none" for a form with no box, where signing up is the yes.
   */
  consent: MarchFormAsks["consent"] | "none";
};

/** What a march's sign-up asks outside the US and the UK: a phone number, with a tick for texts under it, and no postal code. */
export const ABROAD_ASKS: SignupAsks = { phone: true, postcode: "none", city: false, consent: "texts" };

/** What a march's sign-up asks, each part said: unless its `asks` says otherwise, a phone number, and no city. */
export const asksOfMarch = (asks: MarchFormAsks | SignupAsks): SignupAsks => ({ phone: true, city: false, ...asks });

/**
 * A sign-up: the name and email Luma gets, and what else the form asks,
 * kept as a form entry. An optional field left blank is null, and so is
 * one the form doesn't ask.
 */
export type MarchRegistration = {
  name: string;
  email: string;
  phone: PhoneNumber | null;
  postcode: string | null;
  /**
   * The city they picked, by its id in the list of the world's cities,
   * and the country they said it's in, by its code. What takes the form
   * checks the two against the list, which only the server holds
   * (lib/supporters/cities.server.ts).
   */
  city: { id: number; country: string } | null;
  /** The form's tick box. */
  consent: boolean;
  /** The page's utm_source, where the link they followed came from. */
  utmSource: string | null;
};

/** What can be wrong with each field the form checks: the form says each in its own words. */
export type MarchFieldsWrong = {
  name: "missing" | "check";
  email: "missing" | "invalid";
  phone: "invalid";
  /** Not given where it has to be, not one of the country's, or not in its list of them. */
  postcode: "missing" | "invalid" | "unknown";
  /** None picked where one has to be, or not one of the cities of the country they said. */
  city: "missing" | "unknown";
};

/** A sign-up the form can't take, with what's wrong with each field. */
export type MarchInvalid = RefusedFields<"invalid", MarchFieldsWrong>;

export type MarchRegistrationCheck = { ok: true; registration: MarchRegistration } | MarchInvalid;

/** What registering came to, as app/api/march/register answers it. */
export type MarchRegisterResult =
  | { ok: true }
  | MarchInvalid
  /** Stopped by the spam check, on a form that has one. */
  | Refused<SpamReason>;

/** Longer than any real postcode or utm_source. */
const MAX_OPTIONAL_LENGTH = 100;

const text = (input: unknown) => (typeof input === "string" ? input.trim() : "");

/**
 * An optional field as kept: null when blank, and null too when it's too
 * long or has control characters in it, as such a field is worth less than
 * the sign-up, which mustn't fail on it.
 */
function optional(input: unknown): string | null {
  const value = text(input);
  return value && value.length <= MAX_OPTIONAL_LENGTH && !CONTROL_CHARS.test(value) ? value : null;
}

/** What a form says of the postal code it asks, a march's own page's or any other. */
type AsksPostcode = Pick<SignupAsks, "postcode">;

/** Whether a form that asks `asks` asks a postal code at all. */
export const asksPostcode = (asks: AsksPostcode): boolean => asks.postcode !== "none";

/** Whether a form that asks `asks` has to have a postal code. */
export const mustHavePostcode = (asks: AsksPostcode): boolean =>
  asks.postcode === "required" || asks.postcode === "listed";

/** Whether a form that asks `asks` takes only a postal code in its organisation's list of them. */
export const mustBeListed = (asks: AsksPostcode): boolean => asks.postcode === "listed";

/** The city a form sent, as the id it picked and the code of the country it's said to be in, or null without both. */
function cityPicked(raw: Record<string, unknown>): MarchRegistration["city"] {
  const country = text(raw.country);
  return Number.isSafeInteger(raw.city) && country ? { id: raw.city as number, country } : null;
}

/**
 * A sign-up as a form that asks `asks` sent it, read by `country`'s rules:
 * what to keep, or what's wrong with each field. A phone number is read as
 * one of the country the form says it's from (`phoneCountry`), where it asks
 * that, and as one of `country`'s otherwise. What the form doesn't ask
 * isn't read, whatever was sent.
 */
export function checkMarchRegistration(input: unknown, asks: SignupAsks, country: Country): MarchRegistrationCheck {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const name = text(raw.name);
  const email = text(raw.email);
  const fields: MarchInvalid["fields"] = {};
  // A number is kept in international format, or the person is asked to fix it: one that can't be texted is no use.
  const typedPhone = asks.phone ? text(raw.phone) : "";
  const phone = typedPhone ? phoneNumber(typedPhone, phoneCountry(text(raw.phoneCountry)) ?? country) : null;
  // A postal code that's optional and can't be kept is left out, as any optional field is.
  const typedPostcode = asksPostcode(asks) ? optional(raw.postcode) : null;
  const postcode = typedPostcode === null ? null : postalCode(typedPostcode, country);
  const city = asks.city ? cityPicked(raw) : null;

  const nameIs = nameWrong(name);
  if (nameIs) fields.name = nameIs;
  const emailIs = emailWrong(email);
  if (emailIs) fields.email = emailIs;

  if (typedPhone && !phone) fields.phone = "invalid";

  if (mustHavePostcode(asks) && !text(raw.postcode)) fields.postcode = "missing";
  else if (mustHavePostcode(asks) && postcode === null) fields.postcode = "invalid";

  if (asks.city && city === null) fields.city = "missing";

  if (Object.keys(fields).length > 0) return { ok: false, reason: "invalid", fields };
  return {
    ok: true,
    registration: {
      name,
      email,
      phone,
      postcode,
      city,
      consent: asks.consent !== "none" && raw.consent === true,
      utmSource: optional(raw.utmSource),
    },
  };
}
