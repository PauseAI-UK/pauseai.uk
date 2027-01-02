import { describe, expect, it } from "vitest";
import {
  MARCHES,
  marchAt,
  marchDates,
  marchNamed,
  marchNameOf,
  marchOfEvent,
  marchSaid,
  marchTitle,
  type March,
} from "./marches";
import { ABROAD_ASKS } from "./march-registration";
import { PAUSEAI_UK_ORGANISATION } from "./organisations";

const all: March[] = Object.values(MARCHES);

describe("the marches", () => {
  it("says when each is, from when it starts and ends, in its organisation's country's way", () => {
    expect(MARCHES["uk-2026-11"]).toMatchObject({
      dateLong: "Saturday 21st November, 2026",
      dateShort: "Sat 21 Nov 2026",
      dateWritten: "21st November 2026",
      dateIso: "2026-11-21",
      time: "12:00 PM - 3:00 PM",
      zone: "GMT",
    });
    expect(MARCHES["uk-2027-04"]).toMatchObject({
      dateLong: "Saturday 13th March, 2027",
      dateShort: "Sat 13 Mar 2027",
      dateWritten: "13th March 2027",
      dateIso: "2027-03-13",
      // Before the clocks go forward.
      time: "12:00 PM - 3:00 PM",
      zone: "GMT",
    });
    expect(MARCHES["freeze-2027-02"]).toMatchObject({
      dateLong: "Saturday, March 13, 2027",
      dateShort: "Sat, Mar 13, 2027",
      dateWritten: "March 13, 2027",
      dateIso: "2027-03-13",
      // In Pacific Standard Time, the day before the clocks change.
      time: "12:00 PM -⁠ 3:00 PM",
      // The zone alone, as the US has several and says which.
      zone: "PT",
    });
    expect(MARCHES["freeze-new-york"]).toMatchObject({
      dateLong: "Saturday, March 13, 2027",
      time: MARCHES["freeze-2027-02"].time,
      zone: "ET",
    });
    expect(MARCHES["freeze-oslo"]).toMatchObject({
      dateLong: "Saturday, March 13, 2027",
      time: MARCHES["freeze-2027-02"].time,
      zone: "Norway Time",
    });
    expect(MARCHES["freeze-berlin"]).toMatchObject({
      dateLong: "Saturday, March 13, 2027",
      time: MARCHES["freeze-2027-02"].time,
      zone: "Germany Time",
    });
    expect(marchDates(MARCHES["freeze-munich"])).toEqual(marchDates(MARCHES["freeze-berlin"]));
    expect(MARCHES["freeze-canberra"]).toMatchObject({
      // The same day there, though the evening before in the US.
      dateLong: "Saturday, March 13, 2027",
      time: expect.stringMatching(/^11:00\sAM\s-\u2060\s11:45\sAM$/),
      zone: "Sydney Time",
    });
  });

  it("says a march at another time in every way the pages say when it is, and leaves the rest of it as it is", () => {
    const london = MARCHES["uk-2027-04"];
    const moved = marchAt(london, {
      startAt: "2027-04-10T11:00:00Z",
      endAt: "2027-04-10T14:00:00Z",
      timeZone: "Europe/London",
    });
    expect(moved).toEqual({
      ...london,
      startAt: "2027-04-10T11:00:00Z",
      endAt: "2027-04-10T14:00:00Z",
      dateLong: "Saturday 10th April, 2027",
      dateShort: "Sat 10 Apr 2027",
      dateWritten: "10th April 2027",
      dateIso: "2027-04-10",
      time: "12:00 PM - 3:00 PM",
      // In British Summer Time.
      zone: "BST",
    });
    // In another zone, its day and its clock are that zone's.
    expect(marchAt(london, { ...moved, timeZone: "America/Los_Angeles" })).toMatchObject({
      dateIso: "2027-04-10",
      time: "4:00 AM - 7:00 AM",
    });
  });

  it("says of a march what a page's words say of it, as words alone", () => {
    const london = MARCHES["uk-2027-04"];
    expect(marchSaid(london)).toEqual({
      name: london.name,
      city: london.city,
      dateLong: london.dateLong,
      time: london.time,
      zone: london.zone,
    });
  });

  it("takes a march's name from its Luma event's, without a year at its end", () => {
    expect(marchNameOf("March to Freeze AI 2027")).toBe("March to Freeze AI");
    expect(marchNameOf("March Against AI Extinction  2027")).toBe("March Against AI Extinction");
    expect(marchNameOf("March to Freeze AI")).toBe("March to Freeze AI");
    expect(marchNameOf("2027 March to Freeze AI")).toBe("2027 March to Freeze AI");
    expect(marchNameOf("2027")).toBe("2027");
    expect(marchNameOf("March to Freeze AI: NYC")).toBe("March to Freeze AI");
    expect(marchNameOf("March to Freeze AI 2027: New York")).toBe("March to Freeze AI");
  });

  it("gives a march another name, and nothing else of it another", () => {
    const london = MARCHES["uk-2027-04"];
    expect(marchNamed(london, "March for a Pause")).toEqual({ ...london, name: "March for a Pause" });
  });

  it("splits a march's name into a hero's title's two parts, the last two words the marked one", () => {
    expect(marchTitle("March Against AI Extinction")).toEqual(["March Against", "AI Extinction"]);
    expect(marchTitle("March to Freeze AI")).toEqual(["March to", "Freeze AI"]);
    expect(marchTitle(" The  March ")).toEqual(["The", "March"]);
    expect(marchTitle("March")).toEqual(["", "March"]);
  });

  it.each(all)("$path ends after it starts, on its day", (one) => {
    expect(new Date(one.endAt) > new Date(one.startAt)).toBe(true);
  });

  it("has a sign-up for each march to come and a record for each that's over, never both", () => {
    for (const one of all) expect((one.signup === null) !== (one.record === null)).toBe(true);
  });

  // What a yes on a form means is its row of `forms`, one for each organisation that has it, so marches of two
  // organisations can share a form and ask different things.
  it("gives every march an event of its own, and has an organisation's marches that share a form ask the same, but for one outside its country", () => {
    expect(new Set(all.map((one) => one.lumaEventId)).size).toBe(all.length);
    for (const one of all)
      for (const other of all.filter((o) => o.form === one.form && o.organisation === one.organisation))
        if (one.signup?.asks !== ABROAD_ASKS && other.signup?.asks !== ABROAD_ASKS)
          expect(other.signup).toEqual(one.signup);
  });

  it("finds the march a Luma event is", () => {
    for (const one of all) expect(marchOfEvent(one.lumaEventId)).toBe(one);
    expect(marchOfEvent("evt-pub-social")).toBeUndefined();
  });

  it("gives a British date's day its English ending", () => {
    const on = (day: string) =>
      marchDates({
        organisation: PAUSEAI_UK_ORGANISATION,
        startAt: `2027-05-${day}T11:00:00Z`,
        endAt: `2027-05-${day}T14:00:00Z`,
        timeZone: "Europe/London",
      }).dateWritten;
    expect(["01", "02", "03", "04", "11", "12", "13", "21", "22", "23"].map(on)).toEqual(
      ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd"].map((day) => `${day} May 2027`),
    );
  });
});
