import { ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { expect, it } from "vitest";
import {
  freezeCityCopy,
  freezeMarchesWritten,
  freezeSignupWords,
  freezeSignupWordsAt,
  privacyPolicyOf,
} from "@/lib/content/freeze-signups";
import { freezeDescription, freezeTitle } from "@/lib/content/safeai-us/march";
import { marchFormAsks } from "@/lib/content/march-form";
import { MARCHES } from "@/lib/marches";
import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { FORMS } from "@/lib/supporters/forms";
import {
  asksCountry,
  countriesOf,
  FREEZE_LOZENGES,
  FREEZE_SIGNUP_IDS,
  FREEZE_SIGNUPS,
  freezeSignupNamed,
  lozengesAt,
  phoneCountryOf,
  signupIn,
  startingOn,
  type FreezeSignup,
} from "./freeze-signups";
import { MARCH_CITIES } from "./march-places";

const signups: Record<string, FreezeSignup> = FREEZE_SIGNUPS;

it("makes a march's sign-up that march's own: its organisation's, kept as its form, for its Luma event", () => {
  const sanFrancisco = MARCHES["freeze-2027-02"];
  expect(FREEZE_SIGNUPS["san-francisco"]).toMatchObject({
    organisation: ALLIANCE_ORGANISATION,
    form: sanFrancisco.form,
    lumaEventId: sanFrancisco.lumaEventId,
    lumaUrl: null,
    asks: { phone: true, city: false, ...sanFrancisco.signup.asks },
  });
  const london = MARCHES["uk-2027-04"];
  expect(FREEZE_SIGNUPS.london).toMatchObject({
    organisation: PAUSEAI_UK_ORGANISATION,
    form: london.form,
    lumaEventId: london.lumaEventId,
    lumaUrl: london.lumaUrl,
    asks: { phone: true, city: false, ...london.signup.asks },
    guard: "honeypot",
    bulkNotice: london.form,
  });
  expect(FREEZE_SIGNUPS["new-york"]).toEqual({
    ...FREEZE_SIGNUPS["san-francisco"],
    lumaEventId: MARCHES["freeze-new-york"].lumaEventId,
  });
  // Outside the US and the UK, no ZIP code.
  expect(FREEZE_SIGNUPS.oslo).toEqual({
    ...FREEZE_SIGNUPS["san-francisco"],
    lumaEventId: MARCHES["freeze-oslo"].lumaEventId,
    asks: { phone: true, postcode: "none", city: false, consent: "texts" },
  });
  for (const city of ["berlin", "munich", "canberra"] as const)
    expect(FREEZE_SIGNUPS[city]).toEqual({
      ...FREEZE_SIGNUPS.oslo,
      lumaEventId: MARCHES[`freeze-${city}`].lumaEventId,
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

it("finds a sign-up by its id, as an address gives it, and none by another name", () => {
  for (const id of FREEZE_SIGNUP_IDS) expect(freezeSignupNamed(id)).toBe(id);
  expect(freezeSignupNamed("paris")).toBeUndefined();
});

it("reaches every sign-up from one lozenge: a country's own in the country whose organisation keeps it, and one for anywhere else", () => {
  const places = FREEZE_LOZENGES.flatMap((lozenge) => lozenge.places.map((place) => ({ ...place })));
  const anywhereElse = FREEZE_LOZENGES.flatMap((lozenge) => lozenge.anywhereElse ?? []);
  expect([...places.map((place) => place.signup), ...anywhereElse].sort()).toEqual([...FREEZE_SIGNUP_IDS].sort());
  for (const place of places) expect(signups[place.signup].organisation.country).toBe(place.country);
  expect(anywhereElse).toEqual(["elsewhere-world"]);
});

const [sanFrancisco, newYork, london, oslo, berlin, munich, canberra, elsewhere] = lozengesAt("san-francisco");
const all = [
  { code: "DE", name: "Germany" },
  { code: "GB", name: "United Kingdom" },
  { code: "US", name: "United States" },
];

it("has each page's own march's lozenge first, and its own country first somewhere else", () => {
  expect(
    [sanFrancisco, newYork, london, oslo, berlin, munich, canberra, elsewhere].map((lozenge) => lozenge.id),
  ).toEqual(["san-francisco", "new-york", "london", "oslo", "berlin", "munich", "canberra", "elsewhere"]);
  expect(elsewhere.places.map((place) => place.country)).toEqual(["US", "GB"]);
  const uk = lozengesAt("london");
  expect(uk.map((lozenge) => lozenge.id)).toEqual([
    "london",
    "san-francisco",
    "new-york",
    "oslo",
    "berlin",
    "munich",
    "canberra",
    "elsewhere",
  ]);
  expect(uk[7].places.map((place) => place.country)).toEqual(["GB", "US"]);
});

it("starts on a place's lozenge, in the first country it has on that page", () => {
  expect(startingOn("san-francisco", "elsewhere")).toEqual({ lozenge: elsewhere, country: "US" });
  expect(startingOn("san-francisco", "london")).toEqual({ lozenge: london, country: "GB" });
  expect(startingOn("london", "elsewhere").country).toBe("GB");
});

it("takes a phone number to be from the country the march chosen is in, or with no march, the country chosen", () => {
  const places = ["san-francisco", "new-york", "london", "oslo", "berlin", "munich", "canberra", "elsewhere"] as const;
  expect(places.map((place) => phoneCountryOf(startingOn("san-francisco", place)))).toEqual([
    "US",
    "US",
    "GB",
    "NO",
    "DE",
    "DE",
    "AU",
    "US",
  ]);
  expect(phoneCountryOf({ lozenge: elsewhere, country: "GB" })).toBe("GB");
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
  expect(signupIn(london, "GB")).toBe("london");
  expect(signupIn(sanFrancisco, "US")).toBe("san-francisco");
  expect(signupIn(sanFrancisco, "DE")).toBe("san-francisco");
});

it("asks the country of a lozenge offered in more than one, and of no other", () => {
  expect(FREEZE_LOZENGES.map((lozenge) => [lozenge.id, asksCountry(lozenge)])).toEqual([
    ["san-francisco", false],
    ["new-york", false],
    ["london", false],
    ["oslo", false],
    ["berlin", false],
    ["munich", false],
    ["canberra", false],
    ["elsewhere", true],
  ]);
});

it("has words for every sign-up, a march's saying which march, when and where", () => {
  expect(Object.keys(freezeSignupWords)).toEqual(FREEZE_SIGNUP_IDS);
  for (const { id, march: named } of MARCH_CITIES) {
    const march = MARCHES[named];
    // Its times say their zone, as the march is at those times in more than one.
    expect(freezeSignupWords[id].about).toBe(
      `${march.name}, ${march.city}. ${march.dateLong}, ${march.time} ${march.zone}.`,
    );
    expect(freezeSignupWords[id].done.detail("jane.smith@example.com")).toContain(march.dateLong);
  }
  expect(freezeSignupWords["elsewhere-us"].done.detail("jane.smith@example.com")).toContain("jane.smith@example.com");
});

it("says when its march is as the page that draws the form has it, in its line and in the note after registering", () => {
  const moved = {
    ...freezeMarchesWritten["san-francisco"],
    dateLong: "Saturday, March 20, 2027",
    zone: "PDT",
  };
  const words = freezeSignupWordsAt({ ...freezeMarchesWritten, "san-francisco": moved });
  expect(words["san-francisco"].about).toBe(
    `${moved.name}, San Francisco. Saturday, March 20, 2027, ${moved.time} PDT.`,
  );
  expect(words["san-francisco"].done.detail("jane.smith@example.com")).toContain(
    "See you on Saturday, March 20, 2027 in San Francisco!",
  );
});

it("says when its march is, and every city there's one in, to a search engine", () => {
  expect(freezeTitle({ name: "March to Freeze AI", dateShort: "Sat Mar 20, 2027" })).toContain(
    "March to Freeze AI — Sat Mar 20, 2027",
  );
  expect(freezeDescription({ dateLong: "Saturday, March 20, 2027" })).toContain(
    "Saturday, March 20, 2027, in San Francisco, New York, London, Oslo, Berlin, Munich and Canberra.",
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
  expect(freezeSignupWords["san-francisco"].form.name).toBe("Full name");
  expect(freezeSignupWords["elsewhere-us"].form.postcodeHint).toBe("So we know when a march is near you");
  expect(freezeSignupWords["san-francisco"].form.postcodeHint).toBe("For district-based campaigns");
});

it("has words for a postcode the UK's sign-up for no march won't take, which has to have one", () => {
  const { postcode } = freezeSignupWords["elsewhere-gb"].form.wrong;
  expect(postcode.missing).toMatch(/postcode/);
  expect(postcode.invalid).toMatch(/postcode/);
});

it("names who keeps each sign-up, the organisation whose it is", () => {
  for (const id of FREEZE_SIGNUP_IDS) {
    expect(freezeSignupWords[id].form.privacy, id).toContain(signups[id].organisation.name);
    expect(freezeSignupWords[id].form.privacy, id).toMatch(/See its$/);
    expect(freezeSignupWords[id].form.privacyLink, id).toBe("privacy policy");
  }
});

it("links to the keeper's privacy policy, a page of its own site, and at its own address from the other's", () => {
  expect(privacyPolicyOf(PAUSEAI_UK_ORGANISATION, "london")).toBe("/privacy");
  expect(privacyPolicyOf(ALLIANCE_ORGANISATION, "london")).toBe(`${ALLIANCE_ORIGIN}/privacy`);
  expect(privacyPolicyOf(ALLIANCE_ORGANISATION, "san-francisco")).toBe("/privacy");
  expect(privacyPolicyOf(PAUSEAI_UK_ORGANISATION, "san-francisco")).toBe("https://pauseai.uk/privacy");
});

it("says by the button, from any other country, that they'll get March to Freeze AI's emails, and has words for a city it won't take", () => {
  const { form } = freezeSignupWords["elsewhere-world"];
  expect(freezeSignupWords.oslo.form.privacy).toBe(form.privacy);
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
