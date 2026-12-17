import { expect, it } from "vitest";
import { offersSecondSend, secondSendWhen } from "./second-send";

it("is offered until the day it goes begins in the UK, and never without one", () => {
  const at = "2027-01-05T08:00:00.000Z";
  expect(offersSecondSend(undefined, new Date("2026-12-20T12:00:00Z"))).toBe(false);
  expect(offersSecondSend(at, new Date("2027-01-04T23:59:00Z"))).toBe(true);
  expect(offersSecondSend(at, new Date("2027-01-05T00:01:00Z"))).toBe(false);
  // In summer the UK is an hour ahead, so 11:30pm on the day before is already its day.
  expect(offersSecondSend("2027-07-06T07:00:00.000Z", new Date("2027-07-05T23:30:00Z"))).toBe(false);
});

it("says when it goes by its day and the quarter hour its run is in, morning or afternoon", () => {
  expect(secondSendWhen("2027-01-05T08:03:00.000Z")).toEqual({ day: expect.stringMatching(/5 Jan/), time: "8am" });
  expect(secondSendWhen("2027-01-05T08:18:00.000Z").time).toBe("8:15am");
  expect(secondSendWhen("2027-01-05T12:00:00.000Z").time).toBe("12pm");
  expect(secondSendWhen("2027-01-05T00:30:00.000Z").time).toBe("12:30am");
  expect(secondSendWhen("2027-01-05T14:45:00.000Z").time).toBe("2:45pm");
});
