import { expect, it } from "vitest";
import {
  freezeCityCopy,
  freezeDescription,
  freezeLozengeNames,
  freezeMarchesWritten,
  freezePrivacyPath,
  freezeSignupWords,
  freezeSignupWordsAt,
} from "@/lib/content/safeai-us/march";
import { marchFormAsks } from "@/lib/content/march-form";
import { MARCHES } from "@/lib/marches";
import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { FORMS } from "@/lib/supporters/forms";
import {
  asksCountry,
  countriesOf,
  isForAMarch,
  FREEZE_LOZENGES,
  FREEZE_SIGNUP_IDS,
  FREEZE_SIGNUPS,
  freezeSignupAt,
  signupIn,
  startsIn,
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
    asks: { phone: true, city: false, ...marchFormAsks },
    guard: london.signup.guard,
    bulkNotice: london.signup.bulkNotice,
  });
  const sanFrancisco = MARCHES["freeze-2027-02"];
  expect(FREEZE_SIGNUPS["san-francisco"]).toMatchObject({
    organisation: ALLIANCE_ORGANISATION,
    form: sanFrancisco.form,
    lumaEventId: sanFrancisco.lumaEventId,
    asks: { phone: true, city: false, ...sanFrancisco.signup.asks },
  });
  expect(FREEZE_SIGNUPS["new-york"]).toEqual({
    ...FREEZE_SIGNUPS["san-francisco"],
    lumaEventId: MARCHES["freeze-new-york"].lumaEventId,
    route: "register/new-york",
  });
});

it("keeps one for no march as the form every organisation has for it, for no Luma event, asking what its organisation's march asks, but a postal code it must have: in the US one of the list's", () => {
  expect(MARCHES["freeze-2027-02"].signup.asks).toEqual({ postcode: "optional", consent: "texts" });
  expect(FREEZE_SIGNUPS["elsewhere-us"]).toMatchObject({
    organisation: ALLIANCE_ORGANISATION,
    form: "march-interest",
    lumaEventId: null,
    asks: { phone: true, postcode: "listed", city: false, consent: "texts" },
    // Its box is for texts alone, so no email about "No bulk emails" follows it.
    bulkNotice: null,
  });
  expect(FREEZE_SIGNUPS["elsewhere-gb"]).toMatchObject({
    organisation: PAUSEAI_UK_ORGANISATION,
    form: "march-interest",
    lumaEventId: null,
    asks: { phone: true, postcode: "required", city: false, consent: "updates" },
  });
  expect(marchFormAsks).toEqual({ postcode: "optional", consent: "updates" });
  // Its box is a yes to email, so its form has words for where it was ticked.
  expect(FORMS[FREEZE_SIGNUPS["elsewhere-gb"].bulkNotice].where).toBeTruthy();
});

it("keeps one for no march from any other country as March to Freeze AI's, a form of its own with no box, asking their city and no number or postal code", () => {
  expect(FREEZE_SIGNUPS["elsewhere-world"]).toMatchObject({
    organisation: ALLIANCE_ORGANISATION,
    form: "march-interest-city",
    lumaEventId: null,
    asks: { phone: false, postcode: "none", city: true, consent: "none" },
    guard: "honeypot-and-turnstile",
    // It has no box, so no email about "No bulk emails" follows it.
    bulkNotice: null,
  });
  expect(FORMS["march-interest-city"].march).toBe(false);
});

it("sends each sign-up to a route of its own, San Francisco's the one its march's page has always had", () => {
  const routes = FREEZE_SIGNUP_IDS.map((id) => signups[id].route);
  expect(new Set(routes).size).toBe(routes.length);
  expect(FREEZE_SIGNUPS["san-francisco"].route).toBe("register");
  for (const id of FREEZE_SIGNUP_IDS) expect(freezeSignupAt(signups[id].route)).toBe(id);
  expect(freezeSignupAt("register/paris")).toBeUndefined();
});

it("starts on San Francisco's lozenge, and reaches every sign-up from one lozenge: a country's own in the country whose organisation keeps it, and one for anywhere else", () => {
  expect(FREEZE_LOZENGES[0].places[0].signup).toBe("san-francisco");
  const places = FREEZE_LOZENGES.flatMap((lozenge) => lozenge.places.map((place) => ({ ...place })));
  const anywhereElse = FREEZE_LOZENGES.flatMap((lozenge) => lozenge.anywhereElse ?? []);
  expect([...places.map((place) => place.signup), ...anywhereElse].sort()).toEqual([...FREEZE_SIGNUP_IDS].sort());
  for (const place of places) expect(signups[place.signup].organisation.country).toBe(place.country);
  expect(anywhereElse).toEqual(["elsewhere-world"]);
});

const [sanFrancisco, , , elsewhere] = FREEZE_LOZENGES;
const all = [
  { code: "DE", name: "Germany" },
  { code: "GB", name: "United Kingdom" },
  { code: "US", name: "United States" },
];

it("starts each lozenge in its first country", () => {
  expect(FREEZE_LOZENGES.map(startsIn)).toEqual(["US", "US", "GB", "US"]);
});

it("offers a lozenge in its own countries, in its order, and one with a sign-up for anywhere else in every other after them", () => {
  expect(countriesOf(sanFrancisco, all).map((country) => country.code)).toEqual(["US"]);
  expect(countriesOf(elsewhere, all).map((country) => country.code)).toEqual(["US", "GB", "DE"]);
  // A country the list hasn't isn't offered.
  expect(countriesOf(elsewhere, [all[0]])).toEqual([all[0]]);
});

it("makes a country's own sign-up there, the one for anywhere else in any other, and a lozenge's first where it isn't offered", () => {
  expect(signupIn(elsewhere, "US")).toBe("elsewhere-us");
  expect(signupIn(elsewhere, "GB")).toBe("elsewhere-gb");
  expect(signupIn(elsewhere, "DE")).toBe("elsewhere-world");
  expect(signupIn(sanFrancisco, "US")).toBe("san-francisco");
  expect(signupIn(sanFrancisco, "DE")).toBe("san-francisco");
});

it("says which lozenges are for a march: a city's, and not anywhere else's", () => {
  expect(FREEZE_LOZENGES.map((lozenge) => [lozenge.id, isForAMarch(lozenge)])).toEqual([
    ["san-francisco", true],
    ["new-york", true],
    ["london", true],
    ["elsewhere", false],
  ]);
});

it("asks the country of a lozenge offered in more than one, and of no other", () => {
  expect(FREEZE_LOZENGES.map((lozenge) => [lozenge.id, asksCountry(lozenge)])).toEqual([
    ["san-francisco", false],
    ["new-york", false],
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
  expect(freezeSignupWords["new-york"].about).toMatch(/, New York\. .*PM ET\.$/);
  expect(freezeSignupWords.london.done.detail("jane.smith@example.com")).toContain(london.dateLong);
  expect(freezeSignupWords["elsewhere-us"].done.detail("jane.smith@example.com")).toContain("jane.smith@example.com");
});

it("says when each march is as the page that draws the form has it, in its line and in the note after registering", () => {
  const moved = {
    ...freezeMarchesWritten,
    london: { ...freezeMarchesWritten.london, dateLong: "Saturday 10th April, 2027", zone: "BST" },
  };
  const words = freezeSignupWordsAt(moved);
  expect(words.london.about).toContain("Saturday 10th April, 2027, 12:00 PM - 3:00 PM BST.");
  expect(words.london.done.detail("jane.smith@example.com")).toContain(
    "See you on Saturday 10th April, 2027 in London!",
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
  for (const id of ["elsewhere-us", "elsewhere-gb", "elsewhere-world"] as const) {
    expect(freezeSignupWords[id].form.name).toBe("Your name");
    expect(freezeSignupWords[id].form.wrong.name).toEqual({
      missing: "Please enter your name.",
      check: "Please check your name.",
    });
  }
  for (const id of ["san-francisco", "new-york", "london"] as const)
    expect(freezeSignupWords[id].form.name).toBe("Full name");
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

it("names who keeps each sign-up, the organisation whose it is, with that organisation's privacy policy: PauseAI UK's at its own address, and March to Freeze AI's a page of the form's site", () => {
  for (const id of FREEZE_SIGNUP_IDS) {
    const { organisation } = signups[id];
    expect(freezeSignupWords[id].form.privacy, id).toContain(organisation.name);
    expect(freezeSignupWords[id].form.privacy, id).toMatch(/See its$/);
    expect(freezeSignupWords[id].form.privacyLink, id).toBe("privacy policy");
    expect(freezeSignupWords[id].privacyHref, id).toBe(
      organisation === PAUSEAI_UK_ORGANISATION ? `${PAUSEAI_UK_ORGANISATION.origin}/privacy` : freezePrivacyPath,
    );
  }
  expect(freezePrivacyPath).toBe("/privacy");
});

it("says by the button, from any other country, that they'll get March to Freeze AI's emails, and has words for a city it won't take", () => {
  const { form } = freezeSignupWords["elsewhere-world"];
  expect(form.privacy).toMatch(/emails from March to Freeze AI/);
  expect(form.privacy).toMatch(/unsubscribe/);
  expect(form.privacy).not.toMatch(/passed/);
  expect(form.wrong.city.missing).toMatch(/city/);
  expect(form.wrong.city.unknown).toMatch(/city/);
});

it("says which country's cities the city field offers, and that it found none there", () => {
  expect(freezeCityCopy.placeholder("Germany")).toContain("Germany");
  expect(freezeCityCopy.none("Germany")).toContain("Germany");
});
