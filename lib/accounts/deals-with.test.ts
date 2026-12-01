import { expect, it } from "vitest";
import { kindPermission } from "@/lib/email/notification-kinds";
import { canDealWith, categoriesFor, isByEmail, MUST_REACH_CATEGORIES } from "./deals-with";

it("gives the permission a kind's page needs: none, one, or its owner's own page", () => {
  expect(kindPermission("press-finds")).toBeUndefined();
  expect(kindPermission("waiting-room")).toBe("supporters");
  expect(kindPermission("error-seen")).toBe("admin");
  expect(kindPermission("gmail-disconnected")).toBe("own");
});

it("lets someone deal with a category only if they can open the page of every kind in it", () => {
  expect(categoriesFor([])).toEqual(["letters", "press", "events"]);
  expect(categoriesFor(["supporters"])).toEqual(["broadcasts", "supporters", "letters", "press", "events"]);
  // Technical needs admin for Errors; a Gmail on your own page stops nobody.
  expect(categoriesFor(["admin"])).toEqual(["letters", "press", "events", "technical"]);
  expect(canDealWith("technical", ["admin", "supporters"])).toBe(true);
  expect(canDealWith("broadcasts", ["admin"])).toBe(false);
});

it("knows the categories with something that must reach whoever deals with them", () => {
  expect(MUST_REACH_CATEGORIES).toEqual(["broadcasts", "letters", "technical"]);
});

it("knows what can be emailed", () => {
  expect(["nothing", "yours", "everything", "all"].map(isByEmail)).toEqual([true, true, true, false]);
});
