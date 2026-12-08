import { afterEach, expect, it, vi } from "vitest";
import { addRow, addRows, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { firstSeen, newPartsFor } from "./nav-seen.server";

it("dates a part an account first sees now, or on its first sight of the navigation, when the part went live", () => {
  const at = new Date("2026-11-13T12:00:00Z");
  expect(firstSeen(at, false, "2026-11-12")).toEqual(at);
  expect(firstSeen(at, true, "2026-11-12")).toEqual(new Date("2026-11-12"));
  expect(firstSeen(at, true, undefined)).toEqual(new Date("2000-01-01"));
});

const add = (email: string) => addRow("staff_accounts", { email });

describeWithDatabase("the new tag on staff navigation", () => {
  useTestDatabase();

  afterEach(() => vi.useRealTimers());

  /** A day long after any page went live, so none is new by the day it was added. */
  const longAfter = () => vi.useFakeTimers({ now: new Date("2100-01-01T12:00:00Z"), toFake: ["Date"] });

  it("shows nothing as new on a new account's first login, and after", async () => {
    longAfter();
    await add("new@pauseai.uk");
    expect(await newPartsFor("new@pauseai.uk", ["supporters"])).toEqual([]);
    expect(await newPartsFor("new@pauseai.uk", ["supporters"])).toEqual([]);
  });

  it("shows a page they've no row for as new, for 3 days from when they first saw it", async () => {
    await add("jo@pauseai.uk");
    await addRows(
      "staff_nav_seen",
      { email: "jo@pauseai.uk", page: "supporters/people", first_seen_at: "2000-01-01" },
      { email: "jo@pauseai.uk", page: "politicians/people", first_seen_at: "2000-01-01" },
    );
    expect(await newPartsFor("jo@pauseai.uk", ["supporters"])).toContain("supporters/campaigns");
    expect(await newPartsFor("jo@pauseai.uk", ["supporters"])).toContain("supporters/campaigns");
    expect(await newPartsFor("jo@pauseai.uk", ["supporters"])).not.toContain("politicians/people");
    await query(
      "UPDATE staff_nav_seen SET first_seen_at = now() - interval '3 days 1 minute' WHERE page = 'supporters/campaigns'",
    );
    expect(await newPartsFor("jo@pauseai.uk", ["supporters"])).not.toContain("supporters/campaigns");
  });

  it("shows the pages a new tick opens as new", async () => {
    longAfter();
    await add("jo@pauseai.uk");
    expect(await newPartsFor("jo@pauseai.uk", ["outreach/press"])).toEqual([]);
    expect(await newPartsFor("jo@pauseai.uk", ["admin"])).toEqual(
      expect.arrayContaining(["admin/accounts", "admin/audit-log", "admin/sent-emails"]),
    );
  });

  it("keeps a page's row after losing its tick, not showing it", async () => {
    await add("jo@pauseai.uk");
    await addRow("staff_nav_seen", { email: "jo@pauseai.uk", page: "admin/accounts" });
    expect(await newPartsFor("jo@pauseai.uk", [])).not.toContain("admin/accounts");
  });
});
