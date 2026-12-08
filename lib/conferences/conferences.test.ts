import { describe, expect, it } from "vitest";
import {
  daysSpanned,
  eventSlot,
  conferencePath,
  isConferenceSlug,
  isNight,
  nightDate,
  nightDays,
  nightList,
  nightsToOffer,
  nightWords,
} from "./conferences";

describe("isConferenceSlug", () => {
  it("takes lower-case letters and numbers, with single hyphens between", () => {
    expect(isConferenceSlug("pausecon-2027")).toBe(true);
    expect(isConferenceSlug("pausecon")).toBe(true);
    for (const slug of ["", "PauseCon", "pause con", "-pausecon", "pausecon-", "pause--con", "pausecon/2027"])
      expect(isConferenceSlug(slug)).toBe(false);
  });

  it("never takes the name of a page in the code", () => {
    expect(isConferenceSlug("new")).toBe(false);
  });
});

describe("conferencePath", () => {
  it("is the slug at the top of the site", () => {
    expect(conferencePath({ slug: "pausecon-uk-2027" })).toBe("/pausecon-uk-2027");
  });
});

describe("a night", () => {
  it("is a day of the calendar, as yyyy-mm-dd", () => {
    expect(isNight("2027-02-26")).toBe(true);
    for (const night of ["", "26 Feb 2027", "2027-2-26", "2027-02-30", "2027-13-01"])
      expect(isNight(night)).toBe(false);
  });

  it("is said with its weekday, and dated in the middle of its day", () => {
    expect(nightWords("2027-02-26")).toBe("Fri 26 Feb");
    expect(nightDate("2027-02-26").toISOString()).toBe("2027-02-26T12:00:00.000Z");
  });
});

describe("nightList", () => {
  it("says every night, even a run of them in a row", () => {
    expect(nightList(["2027-02-26", "2027-02-27", "2027-02-28", "2027-03-01", "2027-03-02"])).toBe(
      "Fri 26 Feb, Sat 27 Feb, Sun 28 Feb, Mon 1 Mar, Tue 2 Mar",
    );
    expect(nightList(["2027-02-26"])).toBe("Fri 26 Feb");
    expect(nightList([])).toBe("");
  });
});

describe("nightDays", () => {
  it("says each night's day of the month, naming each month once", () => {
    expect(nightDays(["2027-03-04", "2027-03-05", "2027-03-06", "2027-03-07", "2027-03-08"])).toBe("4, 5, 6, 7, 8 Mar");
    expect(nightDays(["2027-02-26", "2027-02-27", "2027-02-28", "2027-03-01", "2027-03-02"])).toBe(
      "26, 27, 28 Feb, 1, 2 Mar",
    );
    expect(nightDays(["2027-03-04"])).toBe("4 Mar");
    expect(nightDays([])).toBe("");
  });
});

describe("daysSpanned", () => {
  const at = (day: string) => new Date(`${day}T10:00:00Z`);

  it("says one day once, and a year two days share once", () => {
    expect(daysSpanned(at("2027-02-27"), at("2027-02-27"))).toBe("27 Feb 2027");
    expect(daysSpanned(at("2027-02-27"), at("2027-03-02"))).toBe("27 Feb – 2 Mar 2027");
    expect(daysSpanned(at("2026-12-30"), at("2027-01-02"))).toBe("30 Dec 2026 – 2 Jan 2027");
  });
});

describe("eventSlot", () => {
  it("says the weekday and time an event starts, in London", () => {
    expect(eventSlot(new Date("2027-02-28T18:30:00Z"))).toBe("Sun 18:30");
    // Summer time: an hour ahead of UTC, and past midnight into the next day.
    expect(eventSlot(new Date("2027-06-05T23:30:00Z"))).toBe("Sun 00:30");
  });
});

describe("nightsToOffer", () => {
  it("offers from the night before the first event to the night of the last", () => {
    expect(nightsToOffer([new Date("2027-03-02T11:00:00Z"), new Date("2027-02-27T10:00:00Z")], [])).toEqual([
      "2027-02-26",
      "2027-02-27",
      "2027-02-28",
      "2027-03-01",
      "2027-03-02",
    ]);
  });

  it("takes an event's day as London's", () => {
    // Half past midnight on 1 June in London, which is still 31 May in UTC.
    expect(nightsToOffer([new Date("2027-05-31T23:30:00Z")], [])).toEqual(["2027-05-31", "2027-06-01"]);
  });

  it("keeps the nights offered already, in order, once each", () => {
    expect(nightsToOffer([new Date("2027-02-27T10:00:00Z")], ["2027-03-05", "2027-02-27"])).toEqual([
      "2027-02-26",
      "2027-02-27",
      "2027-03-05",
    ]);
    expect(nightsToOffer([], ["2027-03-05"])).toEqual(["2027-03-05"]);
    expect(nightsToOffer([], [])).toEqual([]);
  });
});
