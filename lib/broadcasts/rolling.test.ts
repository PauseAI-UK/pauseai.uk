import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import {
  afterChoices,
  afterDaysFit,
  endOfDay,
  eventsLastDay,
  firstAfter,
  isAfterWhat,
  lastDay,
  MOST_AFTER_DAYS,
  pastTheirDays,
} from "./rolling";

const LIST = { topics: ["newsletter" as const] };
const GOING = { topics: [] };

describe("what a rolling broadcast counts from", () => {
  it("offers sign-ups for an event message, or one with an Event filter, and first seen always", () => {
    expect(afterChoices(GOING, {})).toEqual(["event-signup", "first-seen"]);
    expect(afterChoices(LIST, { event: "evt-1" })).toEqual(["event-signup", "first-seen"]);
    expect(afterChoices(LIST, {})).toEqual(["first-seen"]);
  });

  it("starts an event message on sign-ups, and any other on first seen", () => {
    expect(firstAfter(GOING)).toBe("event-signup");
    expect(firstAfter(LIST)).toBe("first-seen");
  });

  it("takes only what it can count from, and whole days from none to a year", () => {
    expect(isAfterWhat("first-seen")).toBe(true);
    expect(isAfterWhat("wrote")).toBe(false);
    expect(afterDaysFit(0)).toBe(true);
    expect(afterDaysFit(MOST_AFTER_DAYS)).toBe(true);
    expect(afterDaysFit(MOST_AFTER_DAYS + 1)).toBe(false);
    expect(afterDaysFit(-1)).toBe(false);
    expect(afterDaysFit(1.5)).toBe(false);
    expect(afterDaysFit("1")).toBe(false);
  });
});

describe("a rolling broadcast's end", () => {
  it("is the start of the next day in London, in winter and in summer", () => {
    expect(endOfDay("2027-02-24", PAUSEAI_UK_ORGANISATION)).toEqual(new Date("2027-02-25T00:00:00Z"));
    expect(endOfDay("2027-06-30", PAUSEAI_UK_ORGANISATION)).toEqual(new Date("2027-06-30T23:00:00Z"));
  });

  it("reads back as the day it's the end of", () => {
    expect(lastDay(endOfDay("2027-02-24", PAUSEAI_UK_ORGANISATION), PAUSEAI_UK_ORGANISATION)).toBe("2027-02-24");
    expect(lastDay(endOfDay("2027-06-30", PAUSEAI_UK_ORGANISATION), PAUSEAI_UK_ORGANISATION)).toBe("2027-06-30");
  });
});

describe("pastTheirDays", () => {
  const signedUp = new Date("2027-01-14T21:40:00Z");

  it("is so once their days have gone by since, to the minute", () => {
    expect(pastTheirDays(signedUp, 1, new Date("2027-01-15T21:39:00Z"))).toBe(false);
    expect(pastTheirDays(signedUp, 1, new Date("2027-01-15T21:40:00Z"))).toBe(true);
  });

  it("is so at once with no days", () => {
    expect(pastTheirDays(signedUp, 0, signedUp)).toBe(true);
  });
});

describe("eventsLastDay", () => {
  it("is the day in London of the last event to start, if it's not past", () => {
    const events = [
      { startAt: new Date("2027-03-02T09:00:00Z") },
      // Late on 1 April by UTC, 2 April in London's summer time.
      { startAt: new Date("2027-04-01T23:30:00Z") },
    ];
    expect(eventsLastDay(events, "2027-01-01", PAUSEAI_UK_ORGANISATION)).toBe("2027-04-02");
    expect(eventsLastDay(events, "2027-04-02", PAUSEAI_UK_ORGANISATION)).toBe("2027-04-02");
    expect(eventsLastDay(events, "2027-04-03", PAUSEAI_UK_ORGANISATION)).toBeNull();
    expect(eventsLastDay([], "2027-01-01", PAUSEAI_UK_ORGANISATION)).toBeNull();
  });
});
