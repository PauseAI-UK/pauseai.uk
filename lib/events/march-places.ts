// Where someone can march in the March to Freeze AI, in one place
// (MARCH_PLACES): each city's march, and their own city, for anyone with no
// march near them. Each organisation's site has a page, for the march it's
// about (PageCity), and every page signs people up for all of them, its own
// first (placesAt()).
// The pages' heroes and form (app/(sites)/_components/) and the count of
// everyone going (lib/events/march.server.ts) read it.
import { MARCHES, type SigningUpMarchId } from "@/lib/marches";

/** Every place, in the order the pages offer them after their own, with its march, or null for one with none yet. */
export const MARCH_PLACES = [
  { id: "san-francisco", march: "freeze-2027-02" },
  { id: "new-york", march: "freeze-new-york" },
  { id: "london", march: "uk-2027-04" },
  { id: "oslo", march: "freeze-oslo" },
  { id: "berlin", march: "freeze-berlin" },
  { id: "munich", march: "freeze-munich" },
  { id: "canberra", march: "freeze-canberra" },
  { id: "elsewhere", march: null },
] as const satisfies readonly { id: string; march: SigningUpMarchId | null }[];

type Place = (typeof MARCH_PLACES)[number];
type PlaceWithMarch = Exclude<Place, { march: null }>;

export type MarchPlaceId = Place["id"];

/** A place with a march, by its id. */
export type MarchCity = PlaceWithMarch["id"];

/** A place whose march a site's page is for: London on PauseAI UK's, and San Francisco on March to Freeze AI's, which has every other city's march too. */
export type PageCity = Extract<MarchCity, "london" | "san-francisco">;

/** Every place with a march. */
export const MARCH_CITIES = MARCH_PLACES.filter((place): place is PlaceWithMarch => place.march !== null);

/** The march in `city`, as it's written. */
export const marchIn = (city: MarchCity) => MARCHES[MARCH_CITIES.find((place) => place.id === city)!.march];

/** `all` with whatever is a page's `own` first, and the rest in their order. */
export const ownFirst = <Each>(all: readonly Each[], own: (each: Each) => boolean): Each[] => [
  ...all.filter(own),
  ...all.filter((each) => !own(each)),
];

/** Every place, as the page for the march in `own` offers them: its own first. */
export const placesAt = (own: PageCity): Place[] => ownFirst<Place>(MARCH_PLACES, (place) => place.id === own);
