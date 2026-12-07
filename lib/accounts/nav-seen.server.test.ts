import { afterEach, expect, it, vi } from "vitest";
import { addRow, addRows, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { firstSeen, newPagesFor } from "./nav-seen.server";

it("dates a page an account first sees now, or on its first sight of the navigation, when the page went live", () => {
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
    expect(await newPagesFor("new@pauseai.uk", ["supporters"])).toEqual([]);
    expect(await newPagesFor("new@pauseai.uk", ["supporters"])).toEqual([]);
  });

  it("shows a page they've no row for as new, for 3 days from when they first saw it", async () => {
    await add("jo@pauseai.uk");
    await addRows(
      "staff_nav_seen",
      { email: "jo@pauseai.uk", page: "supporters", first_seen_at: "2000-01-01" },
      { email: "jo@pauseai.uk", page: "politicians", first_seen_at: "2000-01-01" },
    );
    expect(await newPagesFor("jo@pauseai.uk", ["supporters"])).toContain("campaigns");
    expect(await newPagesFor("jo@pauseai.uk", ["supporters"])).toContain("campaigns");
    expect(await newPagesFor("jo@pauseai.uk", ["supporters"])).not.toContain("politicians");
    await query(
      "UPDATE staff_nav_seen SET first_seen_at = now() - interval '3 days 1 minute' WHERE page = 'campaigns'",
    );
    expect(await newPagesFor("jo@pauseai.uk", ["supporters"])).not.toContain("campaigns");
  });

  it("shows the pages a new permission opens as new", async () => {
    longAfter();
    await add("jo@pauseai.uk");
    expect(await newPagesFor("jo@pauseai.uk", [])).toEqual([]);
    expect(await newPagesFor("jo@pauseai.uk", ["admin"])).toEqual(
      expect.arrayContaining(["accounts", "changes", "sentEmails"]),
    );
  });

  it("keeps a page's row after losing the permission, not showing it", async () => {
    await add("jo@pauseai.uk");
    await addRow("staff_nav_seen", { email: "jo@pauseai.uk", page: "accounts" });
    expect(await newPagesFor("jo@pauseai.uk", [])).not.toContain("accounts");
  });
});
