import { describe, expect, it, vi } from "vitest";
import {
  datesHeldTogether,
  dueIn,
  earliestRun,
  notTooSoon,
  sendsAt,
  staffClock,
  staffDate,
  staffDateOfDay,
  staffDateSpan,
  staffDay,
  staffDayTime,
  staffMoment,
  staffStart,
  staffTime,
  staffToday,
  staffWhen,
  staffWhenShort,
  zoneName,
} from "./staff-time";
import { PAUSEAI_UK_ORGANISATION as UK, ALLIANCE_ORGANISATION as US } from "./organisations";
import { staffVocabulary } from "./staff-vocabulary";

it("names the day, in the organisation's zone, as its country writes it", () => {
  expect(staffDate(new Date("2026-11-03T10:34:56Z"), UK)).toBe("3 Nov 2026");
  // Past midnight in London in summer time, still the day before in UTC.
  expect(staffDate(new Date("2026-07-01T23:30:00Z"), UK)).toBe("2 Jul 2026");
  expect(staffDate(new Date("2026-07-01T22:59:00Z"), UK)).toBe("1 Jul 2026");
  expect(staffDate(new Date("2026-11-03T10:34:56Z"), US)).toBe("Nov 3, 2026");
  // Still the day before on the west coast.
  expect(staffDate(new Date("2026-11-03T07:59:00Z"), US)).toBe("Nov 2, 2026");
  // Under its year's heading, the year goes unsaid.
  expect(staffDate(new Date("2026-11-03T10:34:56Z"), UK, "2026")).toBe("3 Nov");
  expect(staffDate(new Date("2026-11-03T10:34:56Z"), UK, "2025")).toBe("3 Nov 2026");
  expect(staffDate(new Date("2026-11-03T10:34:56Z"), US, "2026")).toBe("Nov 3");
});

it("names a day alone as the day it is, whatever the zone", () => {
  expect(staffDateOfDay("2026-11-03", UK)).toBe("3 Nov 2026");
  expect(staffDateOfDay("2026-11-03", US)).toBe("Nov 3, 2026");
  expect(staffDateOfDay("2026-11-03T00:00:00.000Z", US)).toBe("Nov 3, 2026");
  expect(staffDateOfDay("2026-11-03", UK, "2026")).toBe("3 Nov");
  expect(staffDateOfDay("2026-11-03", US, "2025")).toBe("Nov 3, 2026");
});

it("is the day and the time to the minute, with its zone where the country has several", () => {
  expect(staffTime(new Date("2026-10-16T10:34:56.789Z"), UK)).toBe("16 Oct 2026, 11:34");
  expect(staffTime(new Date("2026-11-16T10:34:56.789Z"), UK)).toBe("16 Nov 2026, 10:34");
  expect(staffTime(new Date("2026-07-01T23:30:00Z"), UK)).toBe("2 Jul 2026, 00:30");
  expect(staffTime(new Date("2026-12-09T22:30:00Z"), US)).toBe("Dec 9, 2026, 2:30 PM PT");
  expect(staffTime(new Date("2027-02-13T19:00:00Z"), US)).toBe("Feb 13, 2027, 11:00 AM PT");
});

it("goes into summer time at 01:00 UTC on the last Sunday of March, and out of it on the last of October, in London", () => {
  expect(staffTime(new Date("2026-03-29T00:59:00Z"), UK)).toBe("29 Mar 2026, 00:59");
  expect(staffTime(new Date("2026-03-29T01:00:00Z"), UK)).toBe("29 Mar 2026, 02:00");
  expect(staffTime(new Date("2026-03-28T23:30:00Z"), UK)).toBe("28 Mar 2026, 23:30");
  expect(staffTime(new Date("2026-03-29T23:30:00Z"), UK)).toBe("30 Mar 2026, 00:30");
  expect(staffTime(new Date("2026-10-25T00:59:00Z"), UK)).toBe("25 Oct 2026, 01:59");
  expect(staffTime(new Date("2026-10-25T01:00:00Z"), UK)).toBe("25 Oct 2026, 01:00");
  expect(staffTime(new Date("2026-10-24T23:30:00Z"), UK)).toBe("25 Oct 2026, 00:30");
  expect(staffTime(new Date("2026-10-25T23:30:00Z"), UK)).toBe("25 Oct 2026, 23:30");
});

it("holds each date in some words together with no-break spaces, the time with it, and leaves the rest", () => {
  expect(datesHeldTogether("Unsubscribed on 20 Sept 2026, from Luma")).toBe("Unsubscribed on 20 Sept 2026, from Luma");
  expect(datesHeldTogether("3 Nov 2026, 10:34 then 16 Oct 2026")).toBe("3 Nov 2026, 10:34 then 16 Oct 2026");
  expect(datesHeldTogether("No date here, 2026")).toBe("No date here, 2026");
  // The other country's way, its time's AM or PM and zone with it.
  expect(datesHeldTogether("Unsubscribed on Sep 20, 2026, from Luma")).toBe("Unsubscribed on Sep 20, 2026, from Luma");
  expect(datesHeldTogether("Dec 9, 2026, 2:30 PM PT then Oct 16, 2026, 11:00 AM")).toBe(
    "Dec 9, 2026, 2:30 PM PT then Oct 16, 2026, 11:00 AM",
  );
});

it("names the weekday, day and month", () => {
  expect(staffDay(new Date("2026-10-16T12:00:00Z"), UK)).toBe("Friday 16 October");
  expect(staffDay(new Date("2026-07-01T23:30:00Z"), UK)).toBe("Thursday 2 July");
  expect(staffDay(new Date("2026-11-16T23:30:00Z"), UK)).toBe("Monday 16 November");
  expect(staffDay(new Date("2026-10-16T12:00:00Z"), US)).toBe("Friday, October 16");
});

it("is the time of day to the minute: on a 24-hour clock, or a 12-hour one, with its zone where the country has several", () => {
  expect(staffClock(new Date("2026-11-16T09:04:56.789Z"), UK)).toBe("09:04");
  expect(staffClock(new Date("2026-10-16T09:04:56.789Z"), UK)).toBe("10:04");
  expect(staffClock(new Date("2026-07-02T23:18:00Z"), UK)).toBe("00:18");
  expect(staffClock(new Date("2026-11-16T09:04:56.789Z"), US)).toBe("1:04 AM PT");
  expect(staffClock(new Date("2026-07-02T19:18:00Z"), US)).toBe("12:18 PM PT");
});

describe("an organisation's time, for when a mailing goes", () => {
  it("reads a moment as its day, hour and minute, in winter and in summer time", () => {
    expect(staffDayTime(new Date("2026-11-30T09:03:00Z"), UK)).toEqual({ day: "2026-11-30", hour: 9, minute: 3 });
    expect(staffDayTime(new Date("2026-07-01T23:30:00Z"), UK)).toEqual({ day: "2026-07-02", hour: 0, minute: 30 });
    expect(staffDayTime(new Date("2026-11-30T07:03:00Z"), US)).toEqual({ day: "2026-11-29", hour: 23, minute: 3 });
    expect(staffDayTime(new Date("2026-07-01T07:00:00Z"), US)).toEqual({ day: "2026-07-01", hour: 0, minute: 0 });
  });

  it("says today in its zone, by the site's clock", () => {
    vi.useFakeTimers({ now: new Date("2026-07-02T03:30:00Z"), toFake: ["Date"] });
    try {
      expect(staffToday(UK)).toBe("2026-07-02");
      expect(staffToday(US)).toBe("2026-07-01");
    } finally {
      vi.useRealTimers();
    }
  });

  it("makes a moment from its day, hour and minute", () => {
    expect(staffMoment("2026-11-30", 9, 0, UK)).toEqual(new Date("2026-11-30T09:00:00.000Z"));
    expect(staffMoment("2026-11-30", 9, 33, UK)).toEqual(new Date("2026-11-30T09:33:00.000Z"));
    expect(staffMoment("2026-07-02", 0, 18, UK)).toEqual(new Date("2026-07-01T23:18:00.000Z"));
    expect(staffMoment("2027-02-13", 11, 0, US)).toEqual(new Date("2027-02-13T19:00:00.000Z"));
    expect(staffMoment("2026-07-01", 23, 48, US)).toEqual(new Date("2026-07-02T06:48:00.000Z"));
    // A zone ahead of UTC.
    const tokyo = { ...UK, timeZone: "Asia/Tokyo" };
    expect(staffMoment("2026-07-02", 0, 18, tokyo)).toEqual(new Date("2026-07-01T15:18:00.000Z"));
  });

  it("makes the right moment on the day the clocks change, a time they skip being that long before the change", () => {
    // London, into summer time at 01:00 UTC and out of it at 01:00 UTC.
    expect(staffMoment("2026-03-29", 0, 30, UK)).toEqual(new Date("2026-03-29T00:30:00.000Z"));
    expect(staffMoment("2026-03-29", 1, 30, UK)).toEqual(new Date("2026-03-29T00:30:00.000Z"));
    expect(staffMoment("2026-03-29", 2, 30, UK)).toEqual(new Date("2026-03-29T01:30:00.000Z"));
    expect(staffMoment("2026-10-25", 0, 30, UK)).toEqual(new Date("2026-10-24T23:30:00.000Z"));
    expect(staffMoment("2026-10-25", 1, 30, UK)).toEqual(new Date("2026-10-25T01:30:00.000Z"));
    // The west coast, into summer time at 10:00 UTC, hours after the same time of day in UTC.
    expect(staffMoment("2026-03-08", 1, 30, US)).toEqual(new Date("2026-03-08T09:30:00.000Z"));
    expect(staffMoment("2026-03-08", 3, 30, US)).toEqual(new Date("2026-03-08T10:30:00.000Z"));
    expect(staffMoment("2026-03-08", 12, 0, US)).toEqual(new Date("2026-03-08T19:00:00.000Z"));
    expect(staffMoment("2026-11-01", 12, 0, US)).toEqual(new Date("2026-11-01T20:00:00.000Z"));
    expect(staffMoment("2026-11-01", 0, 30, US)).toEqual(new Date("2026-11-01T07:30:00.000Z"));
  });

  it("says when, in its zone", () => {
    expect(staffWhen(new Date("2026-10-30T09:18:00Z"), UK)).toBe("Friday 30 October at 09:18");
    expect(staffWhen(new Date("2026-07-02T08:48:00Z"), UK)).toBe("Thursday 2 July at 09:48");
    expect(staffWhenShort(new Date("2026-10-30T09:03:00Z"), UK)).toBe("Fri 30 Oct, 09:03");
    expect(staffWhen(new Date("2026-10-30T09:33:00Z"), UK, "short")).toBe("Fri 30 Oct at 09:33");
    // Overnight, at the hour it is, as the sending runs all night.
    expect(staffWhen(new Date("2026-10-30T03:03:00Z"), UK)).toBe("Friday 30 October at 03:03");
    expect(staffWhen(new Date("2026-07-02T01:03:00Z"), UK)).toBe("Thursday 2 July at 02:03");
    expect(staffWhen(new Date("2026-10-30T16:18:00Z"), US)).toBe("Friday, October 30 at 9:18 AM PT");
    expect(staffWhen(new Date("2026-10-30T16:18:00Z"), US, "short")).toBe("Fri, Oct 30 at 9:18 AM PT");
    expect(staffWhenShort(new Date("2026-10-30T16:03:00Z"), US)).toBe("Fri, Oct 30, 9:03 AM PT");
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

it("says when something starts, in its zone, with its year", () => {
  expect(staffStart(new Date("2026-11-10T18:00:00Z"), UK)).toBe("Tue 10 Nov 2026, 18:00");
  expect(staffStart(new Date("2026-07-02T18:00:00Z"), UK)).toBe("Thu 2 Jul 2026, 19:00");
  expect(staffStart(new Date("2027-02-13T19:00:00Z"), US)).toBe("Sat Feb 13, 2027, 11:00 AM PT");
});

describe("an event's times, in its own zone", () => {
  const teachIn = new Date("2027-01-25T02:00:00Z");

  it("are in the event's zone, named where it isn't the organisation's", () => {
    // 21:00 in New York the day before: its day, its time, and its zone.
    expect(staffStart(teachIn, US, "America/New_York")).toBe("Sun Jan 24, 2027, 9:00 PM EST");
    expect(staffTime(teachIn, UK, "America/New_York")).toBe("24 Jan 2027, 21:00 GMT-5");
    expect(staffDate(teachIn, UK, undefined, "America/New_York")).toBe("24 Jan 2027");
    expect(staffClock(new Date("2027-03-14T14:00:00Z"), UK, "Europe/Brussels")).toBe("15:00 CET");
  });

  it("are as the organisation's own where the event's zone is its, or not known", () => {
    expect(staffStart(teachIn, US, "America/Los_Angeles")).toBe(staffStart(teachIn, US));
    expect(staffTime(teachIn, UK, UK.timeZone)).toBe("25 Jan 2027, 02:00");
    expect(staffTime(teachIn, UK, null)).toBe("25 Jan 2027, 02:00");
  });

  it("are held together with their zone in some words", () => {
    expect(datesHeldTogether("On 24 Jan 2027, 21:00 GMT-5 in New York")).toBe(
      "On 24\u00a0Jan\u00a02027,\u00a021:00\u00a0GMT-5 in New York",
    );
  });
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
    expect(staffDateSpan(march, december, UK)).toBe("4 Mar – 2 Dec 2026");
    expect(staffDateSpan(new Date("2025-11-01T12:00:00Z"), december, UK)).toBe("1 Nov 2025 – 2 Dec 2026");
    expect(staffDateSpan(march, march, UK)).toBe("4 Mar 2026");
    expect(staffDateSpan(march, null, UK)).toBe("4 Mar 2026");
    expect(staffDateSpan(null, december, UK)).toBe("2 Dec 2026");
    expect(staffDateSpan(null, null, UK)).toBeUndefined();
    expect(staffDateSpan(march, december, US)).toBe("Mar 4 – Dec 2, 2026");
    expect(staffDateSpan(new Date("2025-11-01T12:00:00Z"), december, US)).toBe("Nov 1, 2025 – Dec 2, 2026");
    // Under a year's heading, the last day's year goes unsaid too where it's that year.
    expect(staffDateSpan(march, december, UK, "2026")).toBe("4 Mar – 2 Dec");
    expect(staffDateSpan(new Date("2025-11-01T12:00:00Z"), december, UK, "2026")).toBe("1 Nov 2025 – 2 Dec");
    expect(staffDateSpan(march, december, UK, "2027")).toBe("4 Mar – 2 Dec 2026");
    expect(staffDateSpan(march, march, UK, "2026")).toBe("4 Mar");
    expect(staffDateSpan(march, december, US, "2026")).toBe("Mar 4 – Dec 2");
  });
});

describe("zoneName", () => {
  it("names a zone as the organisation's country says one beside a time: the zone alone where it has several, else as the clocks say it that day", () => {
    const march = new Date("2027-03-13T20:00:00Z");
    expect(zoneName(march, US, "America/Los_Angeles")).toBe("PT");
    expect(zoneName(march, US, "America/New_York")).toBe("ET");
    expect(zoneName(march, UK, "Europe/London")).toBe("GMT");
    expect(zoneName(new Date("2027-04-10T11:00:00Z"), UK, "Europe/London")).toBe("BST");
  });
});
