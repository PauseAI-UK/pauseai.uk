import { staffHref } from "@/lib/staff-links";
import { describe, expect, it } from "vitest";
import { backPath, backWithOutcome, connectPath } from "./gmail-connect";

describe("connecting Gmail", () => {
  it("goes back only to a staff page, else to your own", () => {
    expect(backPath(`${staffHref.mailing(4)}?x=1`)).toBe(`${staffHref.mailing(4)}?x=1`);
    expect(backPath("/staff")).toBe("/staff");
    expect(backPath("https://evil.example/staff")).toBe(staffHref.me);
    expect(backPath("/staff//evil.example")).toBe(staffHref.me);
    expect(backPath("/staffing")).toBe(staffHref.me);
    expect(backPath(null)).toBe(staffHref.me);
  });

  it("starts from a page, and says how it ended when it goes back", () => {
    expect(connectPath(staffHref.mailing(4))).toBe(
      "/staff/api/gmail/connect?back=%2Fstaff%2Fpoliticians%2Fmailings%2F4",
    );
    expect(backWithOutcome(staffHref.me, "connected")).toBe(`${staffHref.me}?gmail=connected`);
    expect(backWithOutcome(`${staffHref.mailing("new")}?house=lords&gmail=failed`, "refused")).toBe(
      `${staffHref.mailing("new")}?house=lords&gmail=refused`,
    );
  });
});
