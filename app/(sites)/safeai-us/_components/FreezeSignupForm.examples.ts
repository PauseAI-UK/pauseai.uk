// How many are going to each of the March to Freeze AI's marches, as its
// form is given them, for the component gallery and the components' tests:
// a count for each march, and none Luma could say of.
import type { FreezeSignupId } from "@/lib/events/freeze-signups";

export const exampleCounts: Record<FreezeSignupId, number | null> = {
  "san-francisco": 820,
  "new-york": 150,
  london: 420,
  "elsewhere-us": null,
  "elsewhere-gb": null,
  "elsewhere-world": null,
};

export const noCounts: Record<FreezeSignupId, number | null> = {
  "san-francisco": null,
  "new-york": null,
  london: null,
  "elsewhere-us": null,
  "elsewhere-gb": null,
  "elsewhere-world": null,
};
