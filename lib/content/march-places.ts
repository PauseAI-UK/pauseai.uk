// The words of the choice of where to march (MARCH_PLACES), on both sites'
// pages for the March to Freeze AI.
import {
  MARCH_CITIES,
  marchIn,
  placesAt,
  type MarchCity,
  type MarchPlaceId,
  type PageCity,
} from "@/lib/events/march-places";
import { marchFormCopy } from "./march-form";

const cityNames = Object.fromEntries(MARCH_CITIES.map(({ id }) => [id, marchIn(id).city])) as Record<MarchCity, string>;

/** Each place's name: a march's city, or anywhere else. */
export const marchPlaceNames = { ...cityNames, elsewhere: "My city" } satisfies Record<MarchPlaceId, string>;

/** Every city with a march, as a list in a sentence, as the page for the march in `own` has them: its own first. */
export const everyCity = (own: PageCity) =>
  new Intl.ListFormat("en-GB").format(
    placesAt(own).flatMap(({ id, march }) => (march === null ? [] : [marchPlaceNames[id]])),
  );

export const marchPlacesCopy = {
  where: "Where will you march?",
  /** What a place's button does: register for its march, or, with none yet, ask to be told of one. */
  register: marchFormCopy.submit,
  tellMe: "Tell me when",
  /** How many are going to a march, under its lozenge on the form. */
  count: (going: number) => `${going.toLocaleString("en-GB")} going`,
  /** How many are going to them all, before and after the number. */
  going: { before: "Join", after: `people registered in ${everyCity("london")}` },
};
