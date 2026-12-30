import { globSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { staffHref } from "./staff-links";

/** A helper's address, with each thing's name in it as its place in the folders: `[]`. */
const pattern = (href: string | ((...ids: string[]) => string)) =>
  typeof href === "string" ? href : href(...Array<string>(href.length).fill("[]")).replaceAll("%5B%5D", "[]");

/** Every staff address with a page or a route handler of its own, each folder named for what it holds as `[]`. */
const SERVED = globSync("app/(staff)/staff/(signed-in)/**/{page.tsx,route.ts}").map((file) =>
  file
    .replace("app/(staff)/staff/(signed-in)", "/staff")
    .replace(/\/(page\.tsx|route\.ts)$/, "")
    .replace(/\[\w+\]/g, "[]"),
);

describe("staffHref", () => {
  it("has every staff page but the dashboard, and only addresses that are served", () => {
    const ours = Object.entries(staffHref).map(([name, href]) => pattern(href) + (name.endsWith("Files") ? "/[]" : ""));
    expect(ours.toSorted()).toEqual(SERVED.filter((path) => path !== "/staff").toSorted());
  });

  it("puts what names a thing where its folder is", () => {
    expect(staffHref.supporter(7)).toBe("/staff/supporters/people/7");
    expect(staffHref.supporterLetter(7)).toBe("/staff/supporters/campaigns/letters/7");
    expect(staffHref.mailingLetter(3, 9)).toBe("/staff/politicians/mailings/3/letters/9");
    expect(staffHref.oneOff(2)).toBe("/staff/politicians/correspondence/one-off/2");
  });

  it("makes a name safe for a path", () => {
    expect(staffHref.event("a/b")).toBe("/staff/outreach/events/a%2Fb");
    expect(staffHref.account("jo@pauseai.uk")).toBe("/staff/admin/accounts/jo%40pauseai.uk");
  });
});
