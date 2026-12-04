import { describe, expect, it, vi } from "vitest";
import {
  datesHeldTogether,
  dueIn,
  earliestRun,
  fromLondon,
  notTooSoon,
  londonDayTime,
  londonStart,
  londonWhen,
  londonWhenShort,
  sendsAt,
  staffClock,
  staffDate,
  staffDateSpan,
  staffDay,
  staffTime,
} from "./staff-time";
import { staffVocabulary } from "./staff-vocabulary";

it("names the day, in London", () => {
  expect(staffDate(new Date("2026-11-03T10:34:56Z"))).toBe("3 Nov 2026");
  // Past midnight in London in summer time, still the day before in UTC.
  expect(staffDate(new Date("2026-07-01T23:30:00Z"))).toBe("2 Jul 2026");
  expect(staffDate(new Date("2026-07-01T22:59:00Z"))).toBe("1 Jul 2026");
});

it("is the day and the time to the minute, in London", () => {
  expect(staffTime(new Date("2026-10-16T10:34:56.789Z"))).toBe("16 Oct 2026, 11:34");
  expect(staffTime(new Date("2026-11-16T10:34:56.789Z"))).toBe("16 Nov 2026, 10:34");
  expect(staffTime(new Date("2026-07-01T23:30:00Z"))).toBe("2 Jul 2026, 00:30");
});

it("goes into summer time at 01:00 UTC on the last Sunday of March, and out of it on the last of October", () => {
  expect(staffTime(new Date("2026-03-29T00:59:00Z"))).toBe("29 Mar 2026, 00:59");
  expect(staffTime(new Date("2026-03-29T01:00:00Z"))).toBe("29 Mar 2026, 02:00");
  expect(staffTime(new Date("2026-03-28T23:30:00Z"))).toBe("28 Mar 2026, 23:30");
  expect(staffTime(new Date("2026-03-29T23:30:00Z"))).toBe("30 Mar 2026, 00:30");
  expect(staffTime(new Date("2026-10-25T00:59:00Z"))).toBe("25 Oct 2026, 01:59");
  expect(staffTime(new Date("2026-10-25T01:00:00Z"))).toBe("25 Oct 2026, 01:00");
  expect(staffTime(new Date("2026-10-24T23:30:00Z"))).toBe("25 Oct 2026, 00:30");
  expect(staffTime(new Date("2026-10-25T23:30:00Z"))).toBe("25 Oct 2026, 23:30");
});

it("holds each date in some words together with no-break spaces, the time with it, and leaves the rest", () => {
  expect(datesHeldTogether("Unsubscribed on 20 Sept 2026, from Luma")).toBe("Unsubscribed on 20 Sept 2026, from Luma");
  expect(datesHeldTogether("3 Nov 2026, 10:34 then 16 Oct 2026")).toBe("3 Nov 2026, 10:34 then 16 Oct 2026");
  expect(datesHeldTogether("No date here, 2026")).toBe("No date here, 2026");
});

it("names the weekday, day and month, in London", () => {
  expect(staffDay(new Date("2026-10-16T12:00:00Z"))).toBe("Friday 16 October");
  expect(staffDay(new Date("2026-07-01T23:30:00Z"))).toBe("Thursday 2 July");
  expect(staffDay(new Date("2026-11-16T23:30:00Z"))).toBe("Monday 16 November");
});

it("is the time of day to the minute, in London", () => {
  expect(staffClock(new Date("2026-11-16T09:04:56.789Z"))).toBe("09:04");
  expect(staffClock(new Date("2026-10-16T09:04:56.789Z"))).toBe("10:04");
  expect(staffClock(new Date("2026-07-02T23:18:00Z"))).toBe("00:18");
});

describe("London's time, for when a mailing goes", () => {
  it("reads a moment as London's day, hour and minute, in winter and in summer time", () => {
    expect(londonDayTime(new Date("2026-11-30T09:03:00Z"))).toEqual({ day: "2026-11-30", hour: 9, minute: 3 });
    expect(londonDayTime(new Date("2026-07-01T23:30:00Z"))).toEqual({ day: "2026-07-02", hour: 0, minute: 30 });
  });

  it("makes a moment from London's day, hour and minute, on the hour if no minute's given", () => {
    expect(fromLondon("2026-11-30", 9)).toEqual(new Date("2026-11-30T09:00:00.000Z"));
    expect(fromLondon("2026-11-30", 9, 33)).toEqual(new Date("2026-11-30T09:33:00.000Z"));
    expect(fromLondon("2026-07-02", 0, 18)).toEqual(new Date("2026-07-01T23:18:00.000Z"));
  });

  it("says when, in London", () => {
    expect(londonWhen(new Date("2026-10-30T09:18:00Z"))).toBe("Friday 30 October at 09:18");
    expect(londonWhen(new Date("2026-07-02T08:48:00Z"))).toBe("Thursday 2 July at 09:48");
    expect(londonWhenShort(new Date("2026-10-30T09:03:00Z"))).toBe("Fri 30 Oct, 09:03");
    expect(londonWhen(new Date("2026-10-30T09:33:00Z"), "short")).toBe("Fri 30 Oct at 09:33");
    // Overnight, at the hour it is, as the sending runs all night.
    expect(londonWhen(new Date("2026-10-30T03:03:00Z"))).toBe("Friday 30 October at 03:03");
    expect(londonWhen(new Date("2026-07-02T01:03:00Z"))).toBe("Thursday 2 July at 02:03");
  });
});

it("sends a mailing at the first run of the sending at or after its time, overnight too", () => {
  expect(sendsAt(new Date("2026-10-30T09:18:00.000Z"))).toEqual(new Date("2026-10-30T09:18:00.000Z"));
  // On the hour, as one due before the sending ran every 15 minutes is.
  expect(sendsAt(new Date("2026-10-30T09:00:00.000Z"))).toEqual(new Date("2026-10-30T09:03:00.000Z"));
  expect(sendsAt(new Date("2026-10-30T09:18:30.000Z"))).toEqual(new Date("2026-10-30T09:33:00.000Z"));
  // After the hour's last run, the next hour's first.
  expect(sendsAt(new Date("2026-10-30T09:50:00.000Z"))).toEqual(new Date("2026-10-30T10:03:00.000Z"));
  expect(sendsAt(new Date("2026-10-30T23:50:00.000Z"))).toEqual(new Date("2026-10-31T00:03:00.000Z"));
  expect(sendsAt(new Date("2026-10-30T02:00:00.000Z"))).toEqual(new Date("2026-10-30T02:03:00.000Z"));
});

describe("the first time a mailing can go", () => {
  it("is the first run of the sending at least five minutes away", () => {
    vi.useFakeTimers({ now: new Date("2026-07-01T10:30:00Z"), toFake: ["Date"] });
    try {
      expect(earliestRun()).toEqual(new Date("2026-07-01T10:48:00.000Z"));
      vi.setSystemTime(new Date("2026-07-01T10:43:00Z"));
      expect(earliestRun()).toEqual(new Date("2026-07-01T10:48:00.000Z"));
      vi.setSystemTime(new Date("2026-07-01T10:44:00Z"));
      expect(earliestRun()).toEqual(new Date("2026-07-01T11:03:00.000Z"));
    } finally {
      vi.useRealTimers();
    }
  });

  it("moves a time too soon to it, and keeps any other", () => {
    const earliest = { day: "2026-07-01", hour: 12, minute: 33 };
    expect(notTooSoon({ day: "2026-07-01", hour: 9, minute: 48 }, earliest)).toEqual(earliest);
    expect(notTooSoon({ day: "2026-07-01", hour: 12, minute: 18 }, earliest)).toEqual(earliest);
    expect(notTooSoon({ day: "2026-07-01", hour: 12, minute: 48 }, earliest)).toEqual({
      day: "2026-07-01",
      hour: 12,
      minute: 48,
    });
    expect(notTooSoon({ day: "2026-07-02", hour: 9, minute: 3 }, earliest)).toEqual({
      day: "2026-07-02",
      hour: 9,
      minute: 3,
    });
  });
});

it("says when something starts, in London, with its year", () => {
  expect(londonStart(new Date("2026-11-10T18:00:00Z"))).toBe("Tue 10 Nov 2026, 18:00");
  expect(londonStart(new Date("2026-07-02T18:00:00Z"))).toBe("Thu 2 Jul 2026, 19:00");
});

it("says how long till something: minutes within the hour, hours within two days, then days; or that it's due", () => {
  const from = new Date("2026-11-16T12:00:00Z");
  const at = (minutes: number) => dueIn(new Date(from.getTime() + minutes * 60_000), from);
  const words = staffVocabulary.dueIn;
  expect(at(-5)).toBe(words.now);
  expect(at(0)).toBe(words.now);
  expect(at(0.5)).toBe(words.minutes(1));
  expect(at(40)).toBe("in 40 minutes");
  expect(at(60)).toBe("in 1 hour");
  expect(at(150)).toBe("in 3 hours");
  expect(at(47 * 60)).toBe("in 47 hours");
  expect(at(69 * 60)).toBe(words.days(3));
});

describe("staffDateSpan", () => {
  it("gives from one day to another, the year said once if both are in it, one day if they're the same, or none", () => {
    const march = new Date("2026-03-04T12:00:00Z");
    const december = new Date("2026-12-02T12:00:00Z");
    expect(staffDateSpan(march, december)).toBe("4 Mar – 2 Dec 2026");
    expect(staffDateSpan(new Date("2025-11-01T12:00:00Z"), december)).toBe("1 Nov 2025 – 2 Dec 2026");
    expect(staffDateSpan(march, march)).toBe("4 Mar 2026");
    expect(staffDateSpan(march, null)).toBe("4 Mar 2026");
    expect(staffDateSpan(null, null)).toBeUndefined();
  });
});
