import { expect, it } from "vitest";
import { kindPermission } from "@/lib/email/notification-kinds";
import { canDealWith, categoriesFor, CATEGORIES_WITH_OWN } from "./deals-with";

it("gives the permission a kind's page needs: none, one, or its owner's own page", () => {
  expect(kindPermission("press-finds")).toBeUndefined();
  expect(kindPermission("waiting-room")).toBe("supporters");
  expect(kindPermission("error-seen")).toBe("admin");
  expect(kindPermission("gmail-disconnected")).toBe("own");
});

it("lets someone deal with a category only if they can open the page of every kind in it", () => {
  expect(categoriesFor([])).toEqual(["events", "press"]);
  // Letters needs supporters for Campaigns.
  expect(categoriesFor(["supporters"])).toEqual(["broadcasts", "supporters", "letters", "events", "press"]);
  // Technical needs admin for Errors; a Gmail on your own page stops nobody.
  expect(categoriesFor(["admin"])).toEqual(["events", "press", "technical"]);
  expect(canDealWith("technical", ["admin", "supporters"])).toBe(true);
  expect(canDealWith("broadcasts", ["admin"])).toBe(false);
});

it("knows the categories with something that can be someone's own: a watched mailing or broadcast, or their Gmail", () => {
  expect(CATEGORIES_WITH_OWN).toEqual(["broadcasts", "letters", "technical"]);
});
