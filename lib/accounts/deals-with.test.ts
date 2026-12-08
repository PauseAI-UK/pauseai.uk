import { expect, it } from "vitest";
import { NOTIFICATION_KINDS, NOTIFICATION_PARTS, type NotificationKind } from "@/lib/email/notification-kinds";
import { kindsIn, notificationPartsFor } from "./deals-with";

it("lists the kinds in a part, and puts a Gmail in your own page's alone", () => {
  expect(kindsIn("supporters/campaigns")).toEqual(["campaign-replies"]);
  expect(kindsIn("politicians/addresses-to-fix")).toEqual(["address-blocked"]);
  expect(kindsIn("admin/scheduled-jobs")).toEqual(["import-held", "job-failed", "job-problems", "inbox-disconnected"]);
  expect(Object.values(NOTIFICATION_KINDS).filter((kind: NotificationKind) => kind.part === "me")).toEqual([
    NOTIFICATION_KINDS["gmail-disconnected"],
  ]);
});

it("offers someone All only for the parts they can open", () => {
  expect(notificationPartsFor([])).toEqual([
    "politicians/mailings",
    "politicians/correspondence",
    "politicians/addresses-to-fix",
    "outreach/events",
    "outreach/conferences",
    "outreach/press",
    "admin/scheduled-jobs",
  ]);
  expect(notificationPartsFor(["supporters"])).toEqual(NOTIFICATION_PARTS.filter((part) => part !== "admin/errors"));
  expect(notificationPartsFor(["admin"])).toEqual(NOTIFICATION_PARTS);
});
