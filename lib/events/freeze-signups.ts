// The sign-ups the March to Freeze AI's form makes (app/(sites)/safeai-us/),
// every one's facts in one place (FREEZE_SIGNUPS): whose it is, the form
// it's kept as, the Luma event it registers for or none, what it asks, how
// it tells a bot from a person, and the route it's sent to. One is for a
// city's march, as that march's own sign-up is (lib/marches.ts). One is for
// no march, "somewhere else", in a country: to be told of a march near
// them, kept by the organisation that country's people are. And the form's
// lozenges (FREEZE_LOZENGES), each with the sign-up it leads to in each
// country it's offered in. The form, its words
// (lib/content/safeai-us/march.tsx) and its routes' specs
// (lib/events/march-register.server.ts) all read these.
import type { MarchFormAsks } from "@/lib/march-registration";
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
  /** What it asks, beyond a name, an email and a phone number. */
  asks: MarchFormAsks;
  /** A hidden field alone, or with Turnstile too. */
  guard: MarchSignup["guard"];
  /** Its form, if its box is a yes to email, for the email to someone who has stopped our bulk email. */
  bulkNotice: EmailBoxForm | null;
  /** Where the form sends it, from the march's page (routeBeside()). */
  route: string;
};

/** A march's own sign-up, as its entry in MARCHES says, sent to `route`. */
function forMarch(id: SigningUpMarchId, route: string): FreezeSignup {
  const { organisation, form, lumaEventId, lumaUrl, signup } = MARCHES[id];
  return {
    organisation,
    form,
    lumaEventId,
    lumaUrl,
    asks: signup.asks,
    guard: signup.guard,
    bulkNotice: signup.bulkNotice,
    route,
  };
}

/** The form every organisation keeps a sign-up for no march as. */
const NO_MARCH_FORM = "march-interest" satisfies FormName;

/**
 * Every sign-up the form makes. A march's is that march's, so one made here
 * for London's is PauseAI UK's, as one made on its own page is. One for no
 * march asks what its organisation's march's sign-up asks, but that it
 * has to have a postal code, as nothing else says where the person is: in
 * the US one of the list's, and in the UK, which has no such list, one
 * with a postcode's shape. And it's past the spam check, as the form it's
 * on always has one.
 */
export const FREEZE_SIGNUPS = {
  "san-francisco": forMarch("freeze-2027-02", "register"),
  london: forMarch("uk-2027-04", "register/london"),
  "elsewhere-us": {
    organisation: ALLIANCE_ORGANISATION,
    form: NO_MARCH_FORM,
    lumaEventId: null,
    lumaUrl: null,
    // A ZIP code, which it has to have and which has to be one of the list's, and San Francisco's tick for texts.
    asks: { postcode: "listed", consent: "texts" },
    guard: "honeypot-and-turnstile",
    // Its box is a yes to texts alone.
    bulkNotice: null,
    route: "register/elsewhere-us",
  },
  "elsewhere-gb": {
    organisation: PAUSEAI_UK_ORGANISATION,
    form: NO_MARCH_FORM,
    lumaEventId: null,
    lumaUrl: null,
    // A postcode, which it has to have, and London's tick for updates.
    asks: { postcode: "required", consent: "updates" },
    guard: "honeypot-and-turnstile",
    bulkNotice: NO_MARCH_FORM,
    route: "register/elsewhere-gb",
  },
} satisfies Record<string, FreezeSignup>;

export type FreezeSignupId = keyof typeof FREEZE_SIGNUPS;

export const FREEZE_SIGNUP_IDS = Object.keys(FREEZE_SIGNUPS) as FreezeSignupId[];

/** The sign-up sent to `route`, a path from the march's page, if one is. */
export function freezeSignupAt(route: string): FreezeSignupId | undefined {
  return FREEZE_SIGNUP_IDS.find((id) => FREEZE_SIGNUPS[id].route === route);
}

/** A lozenge's sign-up in one country. */
export type FreezePlace = { country: Country; signup: FreezeSignupId };

/** One of the form's lozenges: its sign-up in each country it's offered in, the first the one it starts on. */
type FreezeLozenge = { id: string; places: readonly [FreezePlace, ...FreezePlace[]] };

/**
 * The form's lozenges, in their order, the first the one the form starts
 * on: where someone will march. One offered in more than one country asks
 * which (asksCountry()).
 */
export const FREEZE_LOZENGES = [
  { id: "san-francisco", places: [{ country: "US", signup: "san-francisco" }] },
  { id: "london", places: [{ country: "GB", signup: "london" }] },
  {
    id: "elsewhere",
    places: [
      { country: "US", signup: "elsewhere-us" },
      { country: "GB", signup: "elsewhere-gb" },
    ],
  },
] as const satisfies readonly FreezeLozenge[];

export type FreezeLozengeId = (typeof FREEZE_LOZENGES)[number]["id"];

/** Whether a lozenge is for a march, as one whose every sign-up registers for a march's event is, and one for anywhere else isn't. */
export function isForAMarch(lozenge: FreezeLozenge): boolean {
  return lozenge.places.every((place) => FREEZE_SIGNUPS[place.signup].lumaEventId !== null);
}

/** Whether a lozenge asks the country, as one offered in more than one does. */
export function asksCountry(lozenge: FreezeLozenge): boolean {
  return lozenge.places.length > 1;
}
