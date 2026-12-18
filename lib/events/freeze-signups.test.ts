import { expect, it } from "vitest";
import {
  freezeCountryName,
  freezeDescription,
  freezeLozengeNames,
  freezeMarchesWritten,
  freezeSignupWords,
  freezeSignupWordsAt,
} from "@/lib/content/safeai-us/march";
import { marchFormAsks } from "@/lib/content/march-form";
import { MARCHES } from "@/lib/marches";
import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { FORMS } from "@/lib/supporters/forms";
import {
  asksCountry,
  isForAMarch,
  FREEZE_LOZENGES,
  FREEZE_SIGNUP_IDS,
  FREEZE_SIGNUPS,
  freezeSignupAt,
  type FreezeSignup,
} from "./freeze-signups";

const signups: Record<string, FreezeSignup> = FREEZE_SIGNUPS;

it("makes a march's sign-up that march's own: its organisation's, kept as its form, for its Luma event", () => {
  const london = MARCHES["uk-2027-04"];
  expect(FREEZE_SIGNUPS.london).toMatchObject({
    organisation: PAUSEAI_UK_ORGANISATION,
    form: london.form,
    lumaEventId: london.lumaEventId,
    lumaUrl: london.lumaUrl,
    asks: marchFormAsks,
    guard: london.signup.guard,
    bulkNotice: london.signup.bulkNotice,
  });
  const sanFrancisco = MARCHES["freeze-2027-02"];
  expect(FREEZE_SIGNUPS["san-francisco"]).toMatchObject({
    organisation: ALLIANCE_ORGANISATION,
    form: sanFrancisco.form,
    lumaEventId: sanFrancisco.lumaEventId,
    asks: sanFrancisco.signup.asks,
  });
});

it("keeps one for no march as the form every organisation has for it, for no Luma event, asking what its organisation's march asks, but a postal code it must have: in the US one of the list's", () => {
  expect(MARCHES["freeze-2027-02"].signup.asks).toEqual({ postcode: "optional", consent: "texts" });
  expect(FREEZE_SIGNUPS["elsewhere-us"]).toMatchObject({
    organisation: ALLIANCE_ORGANISATION,
    form: "march-interest",
    lumaEventId: null,
    asks: { postcode: "listed", consent: "texts" },
    // Its box is for texts alone, so no email about "No bulk emails" follows it.
    bulkNotice: null,
  });
  expect(FREEZE_SIGNUPS["elsewhere-gb"]).toMatchObject({
    organisation: PAUSEAI_UK_ORGANISATION,
    form: "march-interest",
    lumaEventId: null,
    asks: { postcode: "required", consent: "updates" },
  });
  expect(marchFormAsks).toEqual({ postcode: "optional", consent: "updates" });
  // Its box is a yes to email, so its form has words for where it was ticked.
  expect(FORMS[FREEZE_SIGNUPS["elsewhere-gb"].bulkNotice].where).toBeTruthy();
});

it("sends each sign-up to a route of its own, San Francisco's the one its march's page has always had", () => {
  const routes = FREEZE_SIGNUP_IDS.map((id) => signups[id].route);
  expect(new Set(routes).size).toBe(routes.length);
  expect(FREEZE_SIGNUPS["san-francisco"].route).toBe("register");
  for (const id of FREEZE_SIGNUP_IDS) expect(freezeSignupAt(signups[id].route)).toBe(id);
  expect(freezeSignupAt("register/paris")).toBeUndefined();
});

it("starts on San Francisco's lozenge, and reaches every sign-up from one lozenge, in the country whose organisation keeps it", () => {
  expect(FREEZE_LOZENGES[0].places[0].signup).toBe("san-francisco");
  const places = FREEZE_LOZENGES.flatMap((lozenge) => lozenge.places.map((place) => ({ ...place })));
  expect(places.map((place) => place.signup).sort()).toEqual([...FREEZE_SIGNUP_IDS].sort());
  for (const place of places) expect(signups[place.signup].organisation.country).toBe(place.country);
});

it("says which lozenges are for a march: a city's, and not anywhere else's", () => {
  expect(FREEZE_LOZENGES.map((lozenge) => [lozenge.id, isForAMarch(lozenge)])).toEqual([
    ["san-francisco", true],
    ["london", true],
    ["elsewhere", false],
  ]);
});

it("asks the country of a lozenge offered in more than one, and of no other", () => {
  expect(FREEZE_LOZENGES.map((lozenge) => [lozenge.id, asksCountry(lozenge)])).toEqual([
    ["san-francisco", false],
    ["london", false],
    ["elsewhere", true],
  ]);
});

it("has words for every lozenge and every sign-up, a march's saying which march, when and where", () => {
  expect(Object.keys(freezeLozengeNames)).toEqual(FREEZE_LOZENGES.map((lozenge) => lozenge.id));
  expect(Object.keys(freezeSignupWords)).toEqual(FREEZE_SIGNUP_IDS);
  const london = MARCHES["uk-2027-04"];
  // Its times say their zone, as the form is for marches in more than one.
  expect(freezeSignupWords.london.about).toBe(
    `${london.name}, ${london.city}. ${london.dateLong}, ${london.time} ${london.zone}.`,
  );
  expect(freezeSignupWords["san-francisco"].about).toMatch(/PM PT\.$/);
  expect(freezeSignupWords.london.done.detail("jane.smith@example.com")).toContain(london.dateLong);
  expect(freezeSignupWords["elsewhere-us"].done.detail("jane.smith@example.com")).toContain("jane.smith@example.com");
});

it("says when each march is as the page that draws the form has it, in its line and in the note after registering", () => {
  const moved = {
    ...freezeMarchesWritten,
    london: { ...freezeMarchesWritten.london, dateLong: "Saturday 13th March, 2027", zone: "GMT" },
  };
  const words = freezeSignupWordsAt(moved);
  expect(words.london.about).toContain("Saturday 13th March, 2027, 12:00 PM - 3:00 PM GMT.");
  expect(words.london.done.detail("jane.smith@example.com")).toContain(
    "See you on Saturday 13th March, 2027 in London!",
  );
  expect(words["san-francisco"].about).toBe(freezeSignupWords["san-francisco"].about);
  expect(freezeSignupWordsAt(freezeMarchesWritten).london.about).toBe(freezeSignupWords.london.about);
  expect(freezeDescription({ dateLong: "Saturday, March 20, 2027", city: "San Francisco" })).toBe(
    "Join the biggest ever demonstration for AI safety. Saturday, March 20, 2027, San Francisco.",
  );
});

it("gives a march's sign-up its line under the lozenges, and one for no march a title in its place", () => {
  for (const id of FREEZE_SIGNUP_IDS) {
    const { about, title } = freezeSignupWords[id];
    expect((about === null) !== (title === null), id).toBe(true);
    expect(about !== null, id).toBe(FREEZE_SIGNUPS[id].lumaEventId !== null);
  }
});

it("calls the name theirs on a sign-up for no march, in its label and in what's wrong with one, and says what the US's ZIP code is for", () => {
  for (const id of ["elsewhere-us", "elsewhere-gb"] as const) {
    expect(freezeSignupWords[id].form.name).toBe("Your name");
    expect(freezeSignupWords[id].form.wrong.name).toEqual({
      missing: "Please enter your name.",
      check: "Please check your name.",
    });
  }
  for (const id of ["san-francisco", "london"] as const) expect(freezeSignupWords[id].form.name).toBe("Full name");
  expect(freezeSignupWords["elsewhere-us"].form.postcodeHint).toBe("So we know when a march is near you");
  expect(freezeSignupWords["san-francisco"].form.postcodeHint).toBe("For district-based campaigns");
});

it("has words for a postcode the UK's sign-up for no march won't take, which has to have one", () => {
  const { postcode } = freezeSignupWords["elsewhere-gb"].form.wrong;
  expect(postcode.missing).toMatch(/postcode/);
  expect(postcode.invalid).toMatch(/postcode/);
  // London's, which needn't have one, has none.
  expect(freezeSignupWords.london.form.wrong.postcode).toEqual({ missing: "", invalid: "", unknown: "" });
});

it("names each country as the site's own country's English does", () => {
  expect(freezeCountryName("US")).toBe("United States");
  expect(freezeCountryName("GB")).toBe("United Kingdom");
});

it("names who keeps a sign-up that's PauseAI UK's, with its privacy policy at its own address, and gives Safe AI Alliance US's no such line", () => {
  for (const id of ["london", "elsewhere-gb"] as const) {
    expect(freezeSignupWords[id].form.privacy).toContain(PAUSEAI_UK_ORGANISATION.name);
    expect(freezeSignupWords[id].privacyHref).toBe(`${PAUSEAI_UK_ORGANISATION.origin}/privacy`);
  }
  for (const id of ["san-francisco", "elsewhere-us"] as const) expect(freezeSignupWords[id].privacyHref).toBeNull();
});
