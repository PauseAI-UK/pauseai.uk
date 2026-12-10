import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import type { StaffAccount } from "@/lib/accounts/staff-accounts.server";
import AccountHead from "./AccountHead";
import { accountsCopy } from "./copy";

const ALEX: StaffAccount = {
  email: "alex@pauseai.uk",
  name: "Alex Doe",
  permissions: ["supporters"],
  addedBy: "admin@pauseai.uk",
  addedAt: new Date("2026-08-23T10:00:00Z"),
  lastLoginAt: new Date("2026-10-22T08:00:00Z"),
  lastSeenAt: new Date("2026-10-22T09:15:00Z"),
  sessions: 2,
  gmailConnectedAt: null,
  dealsWith: [],
};

describe("AccountHead", () => {
  it("heads the page with their address, and under it their name and when they were last seen", async () => {
    await render(<AccountHead organisation={PAUSEAI_UK_ORGANISATION} account={ALEX} />);
    await expect.element(page.getByRole("heading", { level: 1 })).toHaveTextContent("alex@pauseai.uk");
    expect(page.getByRole("banner").element().textContent).toBe(
      `alex@pauseai.ukAlex Doe · ${accountsCopy.account.lastSeen} 22 Oct 2026, 10:15`,
    );
  });

  it("says they were never seen, with no name before it, for an account that has never logged in", async () => {
    await render(
      <AccountHead organisation={PAUSEAI_UK_ORGANISATION} account={{ ...ALEX, name: null, lastSeenAt: null }} />,
    );
    const head = page.getByRole("banner").element().textContent!;
    expect(head).toContain(`${accountsCopy.account.lastSeen} ${accountsCopy.accounts.never}`);
    expect(head).not.toContain("·");
  });
});
