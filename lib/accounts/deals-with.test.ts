import { expect, it } from "vitest";
import { NOTIFICATION_KINDS, NOTIFICATION_PARTS, type NotificationKind } from "@/lib/email/notification-kinds";
import { STAFF_SECTIONS } from "@/lib/staff-sections";
import {
  counts,
  DEALS_WITH,
  kindsIn,
  notificationPartsFor,
  notificationSectionsFor,
  offeredFor,
  onAllFor,
} from "./deals-with";

it("lists the kinds in a part, and puts a Gmail in your own page's alone", () => {
  expect(kindsIn("supporters/campaigns")).toEqual(["campaign-replies"]);
  expect(kindsIn("politicians/addresses-to-fix")).toEqual(["address-blocked"]);
  expect(kindsIn("admin/scheduled-jobs")).toEqual(["import-held", "job-failed", "job-problems", "inbox-disconnected"]);
  expect(Object.values(NOTIFICATION_KINDS).filter((kind: NotificationKind) => kind.part === "me")).toEqual([
    NOTIFICATION_KINDS["gmail-disconnected"],
  ]);
});

it("offers someone All for the parts they can open, and for each section with notifications they open whole", () => {
  expect(notificationPartsFor(["outreach/press", "politicians/asks"])).toEqual(["outreach/press"]);
  expect(notificationPartsFor(["admin", "supporters", "politicians", "outreach"])).toEqual(NOTIFICATION_PARTS);
  expect(notificationSectionsFor(["outreach", "admin/errors", "politicians/mailings"])).toEqual(["outreach"]);
  // Every section has a part with notifications, so a section's All always covers something.
  expect(STAFF_SECTIONS.every((section) => NOTIFICATION_PARTS.some((part) => part.startsWith(`${section}/`)))).toBe(
    true,
  );
  expect(offeredFor(["outreach", "politicians/mailings", "politicians/asks"])).toEqual([
    "outreach",
    "politicians/mailings",
    "outreach/events",
    "outreach/conferences",
    "outreach/press",
  ]);
  // Each section with notifications, then its parts with them.
  expect(DEALS_WITH.slice(0, 5)).toEqual([
    "supporters",
    "supporters/campaigns",
    "supporters/broadcasts",
    "supporters/waiting-room",
    "politicians",
  ]);
});

it("counts a part's All while it can be opened, and a section's while the whole section is ticked", () => {
  expect(counts(["outreach/press"], "outreach/press")).toBe(true);
  expect(counts(["outreach"], "outreach/press")).toBe(true);
  expect(counts(["outreach/events"], "outreach/press")).toBe(false);
  expect(counts(["outreach"], "outreach")).toBe(true);
  expect(counts(["outreach/press"], "outreach")).toBe(false);
  expect(onAllFor(["outreach"], ["outreach"], "outreach/events")).toBe(true);
  expect(onAllFor(["outreach/events"], ["outreach"], "outreach/events")).toBe(false);
  expect(onAllFor(["outreach/events"], ["outreach/events"], "outreach/events")).toBe(true);
  expect(onAllFor(["outreach"], ["outreach/press"], "outreach/events")).toBe(false);
});
