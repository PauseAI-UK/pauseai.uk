import { expect, it } from "vitest";
import { expectRedirect } from "@/tests/next-headers";
import {
  canonicalSupporter,
  eventsCounted,
  eventsOf,
  registrationStatus,
  signedUpForMarch,
  wantsMarchNearby,
  supporterBadgesOf,
  supporterShows,
  supporterTitle,
  type SupporterActivity,
  type SupporterDetails,
} from "./supporters";
import { supportersCopy } from "./copy";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION, type Organisation } from "@/lib/organisations";

it("counts a sign-up for any march as signing up for a march", () => {
  expect(signedUpForMarch(["luma", "march-2026-11"])).toBe(true);
  expect(signedUpForMarch(["march-2027-04"])).toBe(true);
  expect(signedUpForMarch(["luma", "paper-signup"])).toBe(false);
  expect(signedUpForMarch([])).toBe(false);
  // Asking to be told of a march nearby is no sign-up for one, and is told apart.
  expect(signedUpForMarch(["march-interest"])).toBe(false);
  expect(wantsMarchNearby(["luma", "march-interest"])).toBe(true);
  expect(wantsMarchNearby(["march-2027-04"])).toBe(false);
});

it("gives a registration's status with a capital, or registered when approved or unknown", () => {
  const { statuses, registered } = supportersCopy.supporters.detail;
  expect(registrationStatus("waitlist")).toBe(statuses.waitlist![0].toUpperCase() + statuses.waitlist!.slice(1));
  expect(registrationStatus("waitlist")).toMatch(/^[A-Z]/);
  expect(registrationStatus("approved")).toBe(registered);
  expect(registrationStatus(null)).toBe(registered);
});

it("lists their events, registered for or hosted, and counts the different ones not declined", () => {
  const row = (kind: SupporterActivity["kind"], href: string, detail: string | null = null) =>
    ({ kind, href, detail }) as SupporterActivity;
  const activity = [
    row("luma-registered", "https://luma.com/a", "approved"),
    row("luma-hosted", "https://luma.com/a"),
    row("luma-hosted", "https://luma.com/b"),
    row("luma-registered", "https://luma.com/c", "declined"),
    row("luma-contact", "https://luma.com/d"),
  ];
  expect(eventsOf(activity)).toEqual(activity.slice(0, 4));
  expect(eventsCounted(activity)).toBe(2);
});

it("names a supporter's page after them, or the stand-in when they have no name", () => {
  expect(supporterTitle({ name: "Jane Example" })).toBe("Jane Example");
  expect(supporterTitle({ name: null })).toBe(supportersCopy.supporters.noName);
});

it("gives the supporter at their own ID, and redirects a merged one's old ID to it", async () => {
  const supporter = { summary: { id: 12 } } as SupporterDetails;
  expect(canonicalSupporter(12, supporter)).toBe(supporter);
  expect(await expectRedirect(async () => canonicalSupporter(1035, supporter))).toBe("/staff/supporters/people/12");
});

it("shows of an organisation's other parts only those it has", () => {
  expect(supporterShows(PAUSEAI_UK_ORGANISATION)).toEqual({ events: true, letters: true, mps: true, broadcasts: true });
  // Safe AI Alliance US has Events and Broadcasts of them.
  const alliance = ALLIANCE_ORGANISATION;
  expect(supporterShows(alliance)).toEqual({ events: true, letters: false, mps: false, broadcasts: true });
  const some: Organisation = { ...alliance, parts: ["supporters", "outreach/events"] };
  expect(supporterShows(some)).toEqual({ events: true, letters: true, mps: false, broadcasts: true });
});

it("gives an organisation's supporters the activities whose job it runs, whose part it has, or one of whose forms it has", () => {
  expect(supporterBadgesOf(ALLIANCE_ORGANISATION, [])).toEqual(["lumaContact", "registered"]);
  expect(supporterBadgesOf(ALLIANCE_ORGANISATION, ["march-2027-02", "bulk-upload"])).toEqual([
    "lumaContact",
    "registered",
    "march",
  ]);
  // One with the form to be told of a march nearby has its lozenge, apart from a march sign-up's.
  expect(supporterBadgesOf(ALLIANCE_ORGANISATION, ["march-interest"])).toEqual([
    "lumaContact",
    "registered",
    "marchNearby",
  ]);
  const more: Organisation = {
    ...ALLIANCE_ORGANISATION,
    globalChapter: true,
    parts: ["supporters"],
    lumaCalendar: null,
  };
  expect(supporterBadgesOf(more, ["paper-signup", "whatsapp-join"])).toEqual(["member", "letter", "paper", "whatsapp"]);
});
