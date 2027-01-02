// How many are going to each of the March to Freeze AI's marches, as its
// form is given them, for the component gallery and the components' tests:
// a count for each march, and none Luma could say of.
import type { MarchPlaceId } from "@/lib/events/march-places";

export const exampleCounts: Record<MarchPlaceId, number | null> = {
  "san-francisco": 820,
  "new-york": 150,
  london: 420,
  oslo: 13,
  berlin: 21,
  munich: 9,
  canberra: 7,
  elsewhere: null,
};

export const noCounts: Record<MarchPlaceId, number | null> = {
  "san-francisco": null,
  "new-york": null,
  london: null,
  oslo: null,
  berlin: null,
  munich: null,
  canberra: null,
  elsewhere: null,
};
