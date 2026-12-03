import { expect, it } from "vitest";
import { kindPermission, NOTIFICATION_KINDS, type NotificationKind } from "@/lib/email/notification-kinds";
import { canDealWith, categoriesFor, CATEGORIES_WITH_OWN, kindsIn } from "./deals-with";

it("gives the permission a kind's page needs: none, one, or its owner's own page", () => {
  expect(kindPermission("press-finds")).toBeUndefined();
  expect(kindPermission("waiting-room")).toBe("supporters");
  expect(kindPermission("error-seen")).toBe("admin");
  expect(kindPermission("gmail-disconnected")).toBe("own");
  // Conferences need no permission, but the people waiting at one need supporters.
  expect(kindPermission("conference-waiting")).toBe("supporters");
});

it("lists the kinds in a part, a blocked address in both campaigns and mailings, and a Gmail and a conference's people waiting in none", () => {
  expect(kindsIn("campaigns")).toEqual(["address-blocked", "campaign-replies"]);
  expect(kindsIn("mailings")).toEqual(["address-blocked", "mailing-replies"]);
  expect(kindsIn("waiting-room")).toEqual(["waiting-room"]);
  expect(Object.values(NOTIFICATION_KINDS).filter((kind: NotificationKind) => !kind.categories.length)).toEqual([
    NOTIFICATION_KINDS["conference-waiting"],
    NOTIFICATION_KINDS["gmail-disconnected"],
  ]);
});

it("lets someone deal with a category only if they can open the page of every kind in it", () => {
  expect(categoriesFor([])).toEqual(["mailings", "events", "press"]);
  // Broadcasts, the waiting room and campaigns need supporters.
  expect(categoriesFor(["supporters"])).toEqual([
    "campaigns",
    "broadcasts",
    "waiting-room",
    "mailings",
    "events",
    "press",
  ]);
  // Technical needs admin for Errors.
  expect(categoriesFor(["admin"])).toEqual(["mailings", "events", "press", "technical"]);
  expect(canDealWith("technical", ["admin", "supporters"])).toBe(true);
  expect(canDealWith("broadcasts", ["admin"])).toBe(false);
});

it("knows the categories with something that can be someone's own: a watched broadcast, campaign or mailing", () => {
  expect(CATEGORIES_WITH_OWN).toEqual(["campaigns", "broadcasts", "mailings"]);
});
