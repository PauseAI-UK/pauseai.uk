import { expect, it } from "vitest";
import { marchPlacesCopy } from "@/lib/content/march-places";
import { MARCHES } from "@/lib/marches";
import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { FREEZE_LOZENGES } from "./freeze-signups";
import { MARCH_PLACES, placesAt } from "./march-places";

const away = { own: false, away: true };
const here = { away: false, href: "#register" };

it("offers London on PauseAI UK's site, first, and the rest at March to Freeze AI's, their city chosen there", () => {
  expect(placesAt(PAUSEAI_UK_ORGANISATION)).toEqual([
    { id: "london", hasMarch: true, own: true, ...here },
    { id: "san-francisco", hasMarch: true, ...away, href: "https://marchtofreeze.ai/#register" },
    { id: "elsewhere", hasMarch: false, ...away, href: "https://marchtofreeze.ai/?where=elsewhere#register" },
  ]);
});

it("offers San Francisco on March to Freeze AI's site, first, and their city, with London at PauseAI UK's", () => {
  const london = `https://pauseai.uk${MARCHES["uk-2027-04"].path}#register`;
  expect(placesAt(ALLIANCE_ORGANISATION)).toEqual([
    { id: "san-francisco", hasMarch: true, own: true, ...here },
    { id: "london", hasMarch: true, ...away, href: london },
    { id: "elsewhere", hasMarch: false, own: false, ...here },
  ]);
});

it("has a lozenge on March to Freeze AI's form for each place signed up for there, and no other", () => {
  const there = placesAt(ALLIANCE_ORGANISATION).filter((place) => !place.away);
  expect(FREEZE_LOZENGES.map((lozenge) => lozenge.id)).toEqual(there.map((place) => place.id));
});

it("names every march's city in the count of everyone going", () => {
  for (const { march } of MARCH_PLACES) if (march) expect(marchPlacesCopy.going.after).toContain(MARCHES[march].city);
});
