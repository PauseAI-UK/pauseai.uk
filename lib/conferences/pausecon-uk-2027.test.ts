import { unmarked } from "@/lib/marked";
import { describe, expect, it } from "vitest";
import { pauseConSignupCopy as copy } from "@/lib/content/pauseai-uk/pausecon-signup";
import { checkPauseConSignup, PAUSECON_DAYS, pauseConBedsOpen, pauseConEvents } from "./pausecon-uk-2027";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import type { SignupEvent } from "./signups";

const event = (id: string, startAt: string): SignupEvent => ({
  id,
  name: id,
  url: `https://luma.com/${id}`,
  startAt: new Date(startAt),
  requireApproval: id === "evt-3",
});
/** Each day's event, when the conference's are: Saturday, Sunday, Sunday evening's panel, Monday, and Tuesday's lobby. */
const FIVE = [
  event("evt-1", "2027-02-27T10:00:00Z"),
  event("evt-2", "2027-02-28T10:00:00Z"),
  event("evt-3", "2027-02-28T18:30:00Z"),
  event("evt-4", "2027-03-01T09:30:00Z"),
  event("evt-5", "2027-03-02T11:00:00Z"),
];
const EVENTS = pauseConEvents(FIVE, PAUSEAI_UK_ORGANISATION)!;

/** Ali, who comes to Saturday alone, asks for nothing staff decide, and isn't coming to the march. */
const ali = {
  days: ["saturday"],
  bed: "no",
  name: " Ali Khan ",
  email: " ali@example.com ",
  phone: "07700 900123",
  conduct: true,
  march: "no",
};

/** The march's question, as the form words it. */
const MARCH = unmarked(copy.march.question);

/** What someone coming to the lobby who lives in the UK adds: that they do, and where. */
const lobby = { days: ["lobby"], uk: "yes", postcode: "sw1a1aa", address: " 1 High Street " };

/** What Jane adds, who asks for the panel and a bed: the questions about her. */
const more = { adult: "yes", involved: "I flyer.", concerned: "Loss of control.", why: "To learn." };

const wrong = (input: unknown) => {
  const check = checkPauseConSignup(input, EVENTS, true, "GB");
  return check.ok ? "ok" : check.fields;
};

describe("pauseConEvents", () => {
  it("gives each day its event, and nothing unless there's one a day", () => {
    expect(Object.keys(EVENTS)).toEqual([...PAUSECON_DAYS]);
    expect(EVENTS.saturday.id).toBe("evt-1");
    expect(EVENTS.panel.id).toBe("evt-3");
    expect(EVENTS.lobby.id).toBe("evt-5");
    expect(pauseConEvents(FIVE.slice(1), PAUSEAI_UK_ORGANISATION)).toBeUndefined();
    expect(pauseConEvents([], PAUSEAI_UK_ORGANISATION)).toBeUndefined();
  });

  it("gives each day the event on that day, by London's clock, whatever else the conference has", () => {
    // A social on the Friday before too, and the events in no order: by position, each day would be another's.
    const social = event("evt-social", "2027-02-26T19:00:00Z");
    const days = pauseConEvents([social, ...FIVE].reverse(), PAUSEAI_UK_ORGANISATION)!;
    expect(days).toBeDefined();
    expect(Object.fromEntries(Object.entries(days).map(([day, { id }]) => [day, id]))).toEqual({
      saturday: "evt-1",
      sunday: "evt-2",
      panel: "evt-3",
      monday: "evt-4",
      lobby: "evt-5",
    });
    // Two events on a day that has one is no day's.
    expect(pauseConEvents([...FIVE, event("evt-6", "2027-02-27T14:00:00Z")], PAUSEAI_UK_ORGANISATION)).toBeUndefined();
  });
});

describe("pauseConBedsOpen", () => {
  it("offers accommodation until the end of Friday 12 February 2027 in London", () => {
    expect(pauseConBedsOpen(new Date("2027-02-12T23:59:59Z"))).toBe(true);
    expect(pauseConBedsOpen(new Date("2027-02-13T00:00:00Z"))).toBe(false);
  });
});

describe("checkPauseConSignup", () => {
  it("takes a sign-up for a day, with the code of conduct and the march as its answers", () => {
    expect(checkPauseConSignup(ali, EVENTS, true, "GB")).toEqual({
      ok: true,
      signup: {
        name: "Ali Khan",
        email: "ali@example.com",
        phone: "+447700900123",
        postcode: null,
        addressFirstLine: null,
        consent: false,
        utmSource: null,
        events: ["evt-1"],
        bed: false,
        answers: [
          { question: "I have read and agree to follow the PauseAI code of conduct.", answer: "Yes", fixed: true },
          { question: MARCH, answer: "No" },
        ],
      },
      march: false,
    });
  });

  it("takes the days in the form's order, whatever order they came in, and leaves out any it doesn't know", () => {
    const check = checkPauseConSignup({ ...ali, days: ["monday", "nonsense", "saturday"] }, EVENTS, true, "GB");
    expect(check).toMatchObject({ ok: true, signup: { events: ["evt-1", "evt-4"] } });
  });

  it("keeps the questions about someone who asks for a bed, each as the form words it", () => {
    const jane = {
      ...ali,
      ...more,
      ...lobby,
      days: ["panel", "lobby"],
      bed: "yes",
      march: "yes",
      access: "Step-free access.\nA seat near the front.",
      consent: true,
      utmSource: " nl ",
    };
    expect(checkPauseConSignup(jane, EVENTS, true, "GB")).toMatchObject({
      ok: true,
      signup: {
        postcode: "SW1A 1AA",
        addressFirstLine: "1 High Street",
        consent: true,
        utmSource: "nl",
        events: ["evt-3", "evt-5"],
        bed: true,
        answers: [
          // The answers everyone the form takes gives are fixed.
          { question: "I have read and agree to follow the PauseAI code of conduct.", answer: "Yes", fixed: true },
          { question: copy.lobby.uk, answer: "Yes" },
          { question: copy.about.access, answer: "Step-free access.\nA seat near the front." },
          { question: copy.more.adult, answer: "Yes", fixed: true },
          { question: copy.more.involved, answer: "I flyer." },
          { question: copy.more.concerned, answer: "Loss of control." },
          { question: copy.more.why, answer: "To learn." },
          { question: MARCH, answer: "Yes" },
        ],
      },
      march: true,
    });
    // A bed alone asks them too.
    expect(wrong({ ...ali, bed: "yes" })).toMatchObject({ adult: "missing" });
  });

  it("needs Yes or No to the march from everyone, whichever days they tick", () => {
    for (const days of [["saturday"], ["panel"], ["lobby"]])
      for (const march of [undefined, "", true, "maybe"])
        expect(wrong({ ...ali, days, uk: "no", march })).toEqual({ march: "missing" });
  });

  it("asks someone coming to the lobby from abroad for no postcode or address, and keeps that they said so", () => {
    const check = checkPauseConSignup(
      { ...ali, days: ["lobby"], uk: "no", postcode: "75001", address: "1 Rue" },
      EVENTS,
      true,
      "GB",
    );
    expect(check).toMatchObject({
      ok: true,
      signup: {
        postcode: null,
        addressFirstLine: null,
        answers: [expect.anything(), { question: "Do you live in the UK?", answer: "No" }, expect.anything()],
      },
    });
  });

  it("refuses a postcode that isn't a UK one", () => {
    for (const typed of ["France", "12345", "SW1A", "none", "SW1A\u00001AA"])
      expect(wrong({ ...ali, ...lobby, postcode: typed })).toEqual({ postcode: "check" });
    expect(checkPauseConSignup({ ...ali, ...lobby, postcode: "m11ae" }, EVENTS, true, "GB")).toMatchObject({
      ok: true,
      signup: { postcode: "M1 1AE" },
    });
  });

  it("says what's wrong with each answer of an empty form", () => {
    expect(wrong(null)).toEqual({
      days: "missing",
      bed: "missing",
      name: "missing",
      email: "missing",
      phone: "missing",
      conduct: "missing",
      march: "missing",
    });
    expect(wrong("nonsense")).toMatchObject({ days: "missing" });
    expect(wrong({ days: "saturday", bed: "maybe", name: 7 })).toMatchObject({ days: "missing", bed: "missing" });
  });

  it("refuses answers that aren't what they should be", () => {
    expect(
      wrong({
        ...ali,
        name: "x".repeat(101),
        email: "not an address",
        phone: "12345",
        access: "x".repeat(3001),
      }),
    ).toEqual({ name: "check", email: "invalid", phone: "invalid", access: "long" });
    expect(wrong({ ...ali, email: `${"x".repeat(250)}@example.com` })).toEqual({ email: "invalid" });
    expect(wrong({ ...ali, email: "ali\u0007@example.com" })).toEqual({ email: "invalid" });
    expect(wrong({ ...ali, access: "A bell\u0007" })).toEqual({ access: "long" });
    // A utm_source that isn't one is left out, and the sign-up taken.
    expect(checkPauseConSignup({ ...ali, utmSource: "x".repeat(101) }, EVENTS, true, "GB")).toMatchObject({
      ok: true,
      signup: { utmSource: null },
    });
  });

  it("asks someone who ticks the lobby whether they live in the UK, and one who does for their postcode and address", () => {
    expect(wrong({ ...ali, days: ["lobby"] })).toEqual({ uk: "missing" });
    expect(wrong({ ...ali, days: ["lobby"], uk: "maybe" })).toEqual({ uk: "missing" });
    expect(wrong({ ...ali, days: ["lobby"], uk: "yes" })).toEqual({ postcode: "missing", address: "missing" });
    expect(wrong({ ...ali, ...lobby, postcode: "France", address: "x".repeat(101) })).toEqual({
      postcode: "check",
      address: "check",
    });
    expect(checkPauseConSignup({ ...ali, ...lobby }, EVENTS, true, "GB")).toMatchObject({
      ok: true,
      signup: {
        postcode: "SW1A 1AA",
        addressFirstLine: "1 High Street",
        answers: [expect.anything(), { question: "Do you live in the UK?", answer: "Yes" }, expect.anything()],
      },
    });
    // Any of them sent without the lobby ticked isn't asked for, or kept.
    expect(
      checkPauseConSignup({ ...ali, uk: "yes", postcode: "SW1A 1AA", address: "1 High Street" }, EVENTS, true, "GB"),
    ).toMatchObject({
      ok: true,
      signup: { postcode: null, addressFirstLine: null, answers: [expect.anything(), expect.anything()] },
    });
  });

  it("refuses a bed to someone under 18, who can still come to the days", () => {
    const under = { ...ali, ...more, adult: "no" };
    expect(wrong({ ...under, bed: "yes" })).toEqual({ adult: "under-18" });
    expect(wrong({ ...under, days: ["saturday", "panel"] })).toBe("ok");
    expect(wrong(under)).toBe("ok");
  });

  it("refuses a bed once accommodation has closed, and takes the events without one", () => {
    const closed = (input: unknown) => {
      const check = checkPauseConSignup(input, EVENTS, false, "GB");
      return check.ok ? "ok" : check.fields;
    };
    expect(closed({ ...ali, ...more, bed: "yes" })).toEqual({ bed: "closed" });
    expect(closed(ali)).toBe("ok");
    expect(closed({ ...ali, bed: undefined })).toEqual({ bed: "missing" });
  });

  it("needs every question about them answered, by someone who asks for a bed", () => {
    expect(wrong({ ...ali, bed: "yes" })).toEqual({
      adult: "missing",
      involved: "missing",
      concerned: "missing",
      why: "missing",
    });
    expect(wrong({ ...ali, ...more, bed: "yes", why: "x".repeat(3001) })).toEqual({ why: "long" });
    expect(wrong({ ...ali, ...more, bed: "yes" })).toBe("ok");
  });
});
