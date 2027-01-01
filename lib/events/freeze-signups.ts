// The sign-ups the March to Freeze AI's form makes
// (app/(sites)/_components/FreezeSignupForm.tsx), every one's facts in one
// place (FREEZE_SIGNUPS): whose it is, the form it's kept as, the Luma event
// it registers for or none, what it asks, and how it tells a bot from a
// person. One is for each city's march, as that march's own sign-up is
// (lib/marches.ts). The rest are for no march, "somewhere else", in a
// country: to be told of a march near them, kept by the organisation that
// country's people are, or, in a country no organisation here works in, by
// March to Freeze AI. And the form's lozenges (FREEZE_LOZENGES), each with
// the sign-up it leads to in each country it's offered in, in the order each
// site's page has them (lozengesAt()). The form, its words
// (lib/content/freeze-signups.ts) and its routes' specs
// (lib/events/march-register.server.ts) all read these.
import { MARCH_CITIES, marchIn, ownFirst, type MarchCity, type MarchPlaceId, type PageCity } from "./march-places";
import { asksOfMarch, type SignupAsks } from "@/lib/march-registration";
import { MARCHES, type MarchSignup, type SigningUpMarchId } from "@/lib/marches";
import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION, type Country, type Organisation } from "@/lib/organisations";
import type { EmailBoxForm, FormName } from "@/lib/supporters/forms";

/** A sign-up the form makes. */
export type FreezeSignup = {
  /** Whose it is: who keeps it, whose country's rules read it, and whose Luma key registers it. */
  organisation: Organisation;
  /** The form it's kept as (form_entries.form). */
  form: FormName;
  /** The Luma event it registers them for, its march's; null for one that's for no march. */
  lumaEventId: string | null;
  /** That event's page on Luma, which the form offers when it can't be sent; null for one whose form offers none. */
  lumaUrl: string | null;
  /** What it asks, beyond a name and an email. */
  asks: SignupAsks;
  /** A hidden field alone, or with Turnstile too. */
  guard: MarchSignup["guard"];
  /** Its form, if its box is a yes to email, for the email to someone who has stopped our bulk email. */
  bulkNotice: EmailBoxForm | null;
};

/** A march's own sign-up, as its entry in MARCHES says. */
function forMarch(id: SigningUpMarchId): FreezeSignup {
  const { organisation, form, lumaEventId, lumaUrl, signup } = MARCHES[id];
  return {
    organisation,
    form,
    lumaEventId,
    lumaUrl,
    asks: asksOfMarch(signup.asks),
    guard: signup.guard,
    bulkNotice: signup.bulkNotice,
  };
}

/** The form an organisation keeps a sign-up for no march as, from someone in its own country. */
const NO_MARCH_FORM = "march-interest" satisfies FormName;

/** The form a sign-up for no march is kept as from someone in any other country, who gives their city: it has no box, and the email given is the yes. */
const NO_MARCH_CITY_FORM = "march-interest-city" satisfies FormName;

/**
 * Every sign-up the form makes. A march's is that march's, whichever site
 * it's made on. One for no march, from someone in an organisation's country, asks what that
 * organisation's march's sign-up asks, but that it has to have a postal
 * code, as nothing else says where the person is: in the US one of the
 * list's, and in the UK, which has no such list, one with a postcode's
 * shape. From someone in any other country it's March to Freeze AI's, a
 * sign-up for its updates: it asks their city in place of a postal code,
 * no phone number, and has no tick, as signing up is the yes. And each for
 * no march is past the spam check.
 */
export const FREEZE_SIGNUPS = {
  ...(Object.fromEntries(MARCH_CITIES.map(({ id, march }) => [id, forMarch(march)])) as Record<
    MarchCity,
    FreezeSignup
  >),
  "elsewhere-us": {
    organisation: ALLIANCE_ORGANISATION,
    form: NO_MARCH_FORM,
    lumaEventId: null,
    lumaUrl: null,
    // A ZIP code, which it has to have and which has to be one of the list's, and San Francisco's tick for texts.
    asks: { phone: true, postcode: "listed", city: false, consent: "texts" },
    guard: "honeypot-and-turnstile",
    // Its box is a yes to texts alone.
    bulkNotice: null,
  },
  "elsewhere-gb": {
    organisation: PAUSEAI_UK_ORGANISATION,
    form: NO_MARCH_FORM,
    lumaEventId: null,
    lumaUrl: null,
    // A postcode, which it has to have, and London's tick for updates.
    asks: { phone: true, postcode: "required", city: false, consent: "updates" },
    guard: "honeypot-and-turnstile",
    bulkNotice: NO_MARCH_FORM,
  },
  "elsewhere-world": {
    organisation: ALLIANCE_ORGANISATION,
    form: NO_MARCH_CITY_FORM,
    lumaEventId: null,
    lumaUrl: null,
    // Their city, picked from the list of their country's, which it has to have, and no tick.
    asks: { phone: false, postcode: "none", city: true, consent: "none" },
    guard: "honeypot-and-turnstile",
    // It has no box.
    bulkNotice: null,
  },
} satisfies Record<MarchCity, FreezeSignup> & Record<string, FreezeSignup>;

export type FreezeSignupId = keyof typeof FREEZE_SIGNUPS;

export const FREEZE_SIGNUP_IDS = Object.keys(FREEZE_SIGNUPS) as FreezeSignupId[];

/** The sign-up whose id is `name`, as an address gives it, if one's is. */
export const freezeSignupNamed = (name: string): FreezeSignupId | undefined =>
  FREEZE_SIGNUP_IDS.find((id) => id === name);

/** A lozenge's sign-up in a country that has one of its own. */
export type FreezePlace = { country: Country; signup: FreezeSignupId };

/** One of the form's lozenges. */
export type FreezeLozenge = {
  /** The place it's for (MARCH_PLACES). */
  id: MarchPlaceId;
  /** Its sign-up in each country that has one of its own, the first the one it starts on. */
  places: readonly FreezePlace[];
  /** Its sign-up in every other country, or null for a lozenge offered in its places' countries alone. */
  anywhereElse: FreezeSignupId | null;
};

/** The form's lozenges, one for each place. One offered in more than one country asks which (asksCountry()). */
export const FREEZE_LOZENGES: readonly FreezeLozenge[] = [
  ...MARCH_CITIES.map(({ id }) => ({
    id,
    places: [{ country: marchIn(id).organisation.country, signup: id }],
    anywhereElse: null,
  })),
  {
    id: "elsewhere",
    places: [
      { country: "US", signup: "elsewhere-us" },
      { country: "GB", signup: "elsewhere-gb" },
    ],
    anywhereElse: "elsewhere-world",
  },
];

/**
 * The form's lozenges on the page of the march in `own`, in their order: its
 * own first, which the form starts on, and each with the page's own country
 * first, where it has a sign-up there.
 */
export function lozengesAt(own: PageCity): FreezeLozenge[] {
  const { country } = marchIn(own).organisation;
  return ownFirst<FreezeLozenge>(FREEZE_LOZENGES, (lozenge) => lozenge.id === own).map((lozenge) => ({
    ...lozenge,
    places: ownFirst(lozenge.places, (place) => place.country === country),
  }));
}

/** Every sign-up a lozenge makes: each of its countries', and its one for anywhere else. */
function signupsOf(lozenge: FreezeLozenge): FreezeSignupId[] {
  const own = lozenge.places.map((place) => place.signup);
  return lozenge.anywhereElse === null ? own : [...own, lozenge.anywhereElse];
}

/** Whether a lozenge asks the country, as one offered in more than one does. */
export function asksCountry(lozenge: FreezeLozenge): boolean {
  return signupsOf(lozenge).length > 1;
}

/** Where someone will march, as the form has it chosen: which lozenge, and in which country, by its code. */
export type FreezeChosen = { lozenge: FreezeLozenge; country: string };

/** The lozenge for `place`, on the page of the march in `own`, in the country it starts in there. */
export function startingOn(own: PageCity, place: MarchPlaceId): FreezeChosen {
  const lozenge = lozengesAt(own).find((each) => each.id === place)!;
  return { lozenge, country: lozenge.places[0].country };
}

/** The country someone who chose `chosen` most likely has a phone number of, by its code: their march's, or with no march, the one they chose. */
export function phoneCountryOf({ lozenge, country }: FreezeChosen): string {
  const city = MARCH_CITIES.find(({ id }) => id === lozenge.id);
  return city ? MARCHES[city.march].country : country;
}

/**
 * The countries a lozenge is offered in, of `all`, every country there is,
 * each with its `code`: those with a sign-up of their own first, in the
 * lozenge's order, then, for a lozenge with a sign-up for anywhere else,
 * every other, in the order given.
 */
export function countriesOf<Listed extends { code: string }>(lozenge: FreezeLozenge, all: readonly Listed[]): Listed[] {
  const own = lozenge.places.flatMap((place) => all.filter((country) => country.code === place.country));
  if (lozenge.anywhereElse === null) return own;
  return [...own, ...all.filter((country) => !own.includes(country))];
}

/**
 * The sign-up a lozenge makes in the country with the code `country`: that
 * country's own, or else the lozenge's for anywhere else. In a country
 * it isn't offered in, the one it starts on.
 */
export function signupIn(lozenge: FreezeLozenge, country: string): FreezeSignupId {
  const own = lozenge.places.find((place) => place.country === country);
  return own?.signup ?? lozenge.anywhereElse ?? lozenge.places[0].signup;
}
