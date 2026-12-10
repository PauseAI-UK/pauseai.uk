import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { action } from "@/tests/browser/staff";
import StaffSessions from "./StaffSessions";
import { accountsCopy } from "./copy";
import { shellCopy } from "../shell/copy";

describe("StaffSessions", () => {
  it("lists each session, marks this browser's, and logs out of all of them with a POST", async () => {
    await render(
      <StaffSessions
        organisation={PAUSEAI_UK_ORGANISATION}
        sessions={[
          {
            id: "session-1",
            userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:131.0) Gecko/20100101 Firefox/131.0",
            startedAt: new Date("2026-10-22T09:00:00Z"),
            expiresAt: new Date("2026-10-23T09:00:00Z"),
            remember: false,
            current: true,
          },
          {
            id: "session-2",
            userAgent: null,
            startedAt: new Date("2026-10-20T08:00:00Z"),
            expiresAt: new Date("2026-11-21T08:00:00Z"),
            remember: true,
            current: false,
          },
        ]}
      />,
    );
    const copy = accountsCopy.sessions;
    // A card, with what the sessions are over them.
    const card = page.getByRole("region", { name: accountsCopy.me.sessionsTitle });
    await expect.element(card.getByText("You're logged into the PauseAI Staff pages on these devices.")).toBeVisible();
    // A row each: its browser and system, or that they're not known; when it began and ends; and only one that's kept says so.
    const rows = card.getByRole("list", { name: accountsCopy.me.sessionsTitle }).getByRole("listitem").all();
    expect(rows.map((row) => row.element().textContent)).toEqual([
      `Firefox · Linux${copy.thisBrowser}${copy.started} 22 Oct 2026, 10:00 · ${copy.ends} 23 Oct 2026, 10:00${shellCopy.nav.logout}`,
      `${copy.unknown}${copy.started} 20 Oct 2026, 09:00 · ${copy.ends} 21 Nov 2026, 08:00 · ${copy.kept}${shellCopy.nav.logout}`,
    ]);
    const form = page.getByRole("button", { name: copy.logOutEverywhere }).element().closest("form")!;
    expect(form.getAttribute("method")).toBe("post");
    expect(form.getAttribute("action")).toBe("/staff/api/logout");
    expect(new FormData(form).get("everywhere")).toBe("1");
    // Each row's Log out ends that one.
    const ones = page.getByRole("button", { name: shellCopy.nav.logout }).all();
    expect(ones.map((button) => new FormData(button.element().closest("form")!).get("session"))).toEqual([
      "session-1",
      "session-2",
    ]);
  });

  it("lists a staff member's sessions for an admin, with no Log out on each, and ends them all through its action", async () => {
    const end = action();
    await render(
      <StaffSessions
        organisation={PAUSEAI_UK_ORGANISATION}
        sessions={[
          {
            id: "session-1",
            userAgent: null,
            startedAt: new Date("2026-10-22T09:00:00Z"),
            expiresAt: new Date("2026-10-23T09:00:00Z"),
            remember: false,
            current: false,
          },
        ]}
        of={{ email: "alex@pauseai.uk", end: end.fn }}
      />,
    );
    const copy = accountsCopy.account;
    const card = page.getByRole("region", { name: copy.sessionsTitle });
    await expect.element(card).toBeVisible();
    expect(card.element().textContent).not.toContain(accountsCopy.sessions.intro("PauseAI"));
    expect(card.element().textContent).not.toContain(copy.noSessions);
    expect(page.getByRole("button", { name: shellCopy.nav.logout, exact: true }).all()).toHaveLength(0);
    await page.getByRole("button", { name: copy.logOutEverywhere }).click();
    await vi.waitFor(() => expect(end.sent).toEqual([{ email: "alex@pauseai.uk" }]));
  });

  it("says a staff member is logged in nowhere, with nothing to end", async () => {
    await render(
      <StaffSessions
        organisation={PAUSEAI_UK_ORGANISATION}
        sessions={[]}
        of={{ email: "alex@pauseai.uk", end: action().fn }}
      />,
    );
    const copy = accountsCopy.account;
    await expect.element(page.getByText(copy.noSessions)).toBeVisible();
    expect(page.getByRole("button").all()).toHaveLength(0);
  });
});
