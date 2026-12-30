// The words of the choice of where to march (MARCH_PLACES), on both sites'
// pages for the March to Freeze AI.
import { placesAt, type MarchPlaceId } from "@/lib/events/march-places";
import { MARCHES } from "@/lib/marches";
import { marchFormCopy } from "./march-form";

/** Each place's name: a march's city, or anywhere else. */
export const marchPlaceNames: Record<MarchPlaceId, string> = {
  "san-francisco": MARCHES["freeze-2027-02"].city,
  "new-york": MARCHES["freeze-new-york"].city,
  london: MARCHES["uk-2027-04"].city,
  elsewhere: "My city",
};

/** Every city with a march, London first, as a list in a sentence. */
const everyCity = new Intl.ListFormat("en-GB").format(
  placesAt("london").flatMap(({ id, march }) => (march === null ? [] : [marchPlaceNames[id]])),
);

export const marchPlacesCopy = {
  where: "Where will you march?",
  /** What a place's button does: register for its march, or, with none yet, ask to be told of one. */
  register: marchFormCopy.submit,
  tellMe: "Tell me when",
  /** How many are going to a march, under its lozenge on the form. */
  count: (going: number) => `${going.toLocaleString("en-GB")} going`,
  /** How many are going to them all, before and after the number. */
  going: { before: "Join", after: `people registered in ${everyCity}` },
};
