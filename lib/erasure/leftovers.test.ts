import { staffHref } from "@/lib/staff-links";
import { expect, it } from "vitest";
import { erasedPath, eraseLeftovers } from "./leftovers";

it("sends an erasure to the list saying so, with what couldn't be cleared, if anything", () => {
  expect(erasedPath([])).toBe(`${staffHref.supporters}?erased=1`);
  expect(erasedPath(["mail", "oneOffs"])).toBe(`${staffHref.supporters}?erased=partly&why=mail,oneOffs`);
});

it("reads only the codes it knows from an erasure's address", () => {
  expect(eraseLeftovers("oneOffs,someone's words")).toEqual(["oneOffs"]);
  expect(eraseLeftovers("")).toEqual([]);
});
