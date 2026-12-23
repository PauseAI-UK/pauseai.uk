// The words of the choice of where to march (MARCH_PLACES), on both sites'
// pages for the March to Freeze AI.
import type { MarchPlaceId } from "@/lib/events/march-places";
import { MARCHES } from "@/lib/marches";
import { marchFormCopy } from "./march-form";

const london = MARCHES["uk-2027-04"].city;
const sanFrancisco = MARCHES["freeze-2027-02"].city;

/** Each place's name: a march's city, or anywhere else. */
export const marchPlaceNames: Record<MarchPlaceId, string> = {
  london,
  "san-francisco": sanFrancisco,
  elsewhere: "My city",
};

export const marchPlacesCopy = {
  where: "Where will you march?",
  /** What a place's button does: register for its march, or, with none yet, ask to be told of one. */
  register: marchFormCopy.submit,
  tellMe: "Tell me when",
  /** What the mark on a link to the other site says to a screen reader. */
  newTab: "(opens in a new tab)",
  /** How many are going, before and after the number. */
  going: { before: "Join", after: `people registered in ${london} and ${sanFrancisco}` },
};
