// Where someone can march in the March to Freeze AI, in one place
// (MARCH_PLACES): each city's march, and their own city, for anyone with no
// march near them. Each is signed up for on one site alone, that of the
// organisation that keeps the sign-up. Both sites' heroes, the form at
// March to Freeze AI's (app/(sites)/safeai-us/) and the count of everyone
// going (lib/events/march.server.ts) read it.
import { MARCHES, type SigningUpMarchId } from "@/lib/marches";
import { ALLIANCE_ORGANISATION, pageElsewhere, type Organisation } from "@/lib/organisations";

/** What an address says to start March to Freeze AI's form on a place, by its id. */
export const WHERE_PARAM = "where";

/** The id of the form on every march's page, which a link to a place goes down to. */
const FORM = "#register";

type Place = {
  id: string;
  /** Its march, or null for one with none yet. */
  march: SigningUpMarchId | null;
  /** Whose site signs people up for it. */
  organisation: Organisation;
  /** The page of that site its form is on, starting on this place. */
  path: string;
};

/** A city's march, signed up for on the march's own page, whose form starts on it. */
function marchIn<Id extends string>(id: Id, march: SigningUpMarchId) {
  const { organisation, path } = MARCHES[march];
  return { id, march, organisation, path };
}

/** Every place, in the order the count names their cities. */
export const MARCH_PLACES = [
  marchIn("london", "uk-2027-04"),
  marchIn("san-francisco", "freeze-2027-02"),
  {
    id: "elsewhere",
    march: null,
    organisation: ALLIANCE_ORGANISATION,
    path: `${MARCHES["freeze-2027-02"].path}?${WHERE_PARAM}=elsewhere`,
  },
] as const satisfies readonly Place[];

export type MarchPlaceId = (typeof MARCH_PLACES)[number]["id"];

/** A place, as a page of one organisation's site offers it. */
export type OfferedPlace = {
  id: MarchPlaceId;
  /** Whether it has a march to register for. */
  hasMarch: boolean;
  /** Whether it's the march that site is for. */
  own: boolean;
  /** Whether it's signed up for on another site. */
  away: boolean;
  /** Where its form is: down the page, or on the other site. */
  href: string;
};

/** Every place, as a page of `here`'s site offers them: its own march first. */
export function placesAt(here: Organisation): OfferedPlace[] {
  const offered = MARCH_PLACES.map(({ id, march, organisation, path }) => {
    const page = pageElsewhere(here, organisation, `${path}${FORM}`);
    return {
      id,
      hasMarch: march !== null,
      own: march !== null && page === null,
      away: page !== null,
      href: page ?? FORM,
    };
  });
  return [...offered.filter((place) => place.own), ...offered.filter((place) => !place.own)];
}
