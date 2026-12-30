import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import type { StaffAccount } from "@/lib/accounts/staff-accounts.server";
import { refused } from "@/lib/form-result";
import { action } from "@/tests/browser/staff";
import AccountFacts from "./AccountFacts";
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
  gmailConnectedAt: new Date("2026-10-21T09:00:00Z"),
  dealsWith: [],
};

const copy = accountsCopy.account;
const facts = () =>
  page
    .getByRole("region", { name: copy.accountTitle })
    .getByRole("listitem")
    .all()
    .map((item) => item.element().textContent);

describe("AccountFacts", () => {
  it("says when and by whom the account was added, when it last logged in, and since when its Gmail is connected", async () => {
    await render(<AccountFacts organisation={PAUSEAI_UK_ORGANISATION} account={ALEX} remove={action().fn} />);
    expect(facts()).toEqual([
      `${copy.added("23 Aug 2026")} ${accountsCopy.accounts.addedBy("admin@pauseai.uk")}`,
      `${copy.lastLogin} 22 Oct 2026, 09:00`,
      copy.gmail("21 Oct 2026"),
    ]);
  });

  it("says its first login added it, that it has never logged in since, and nothing of a Gmail it hasn't", async () => {
    await render(
      <AccountFacts
        organisation={PAUSEAI_UK_ORGANISATION}
        account={{ ...ALEX, addedBy: "login", lastLoginAt: null, gmailConnectedAt: null }}
        remove={action().fn}
      />,
    );
    expect(facts()).toEqual([
      `${copy.added("23 Aug 2026")} ${accountsCopy.accounts.addedByLogin}`,
      `${copy.lastLogin} ${accountsCopy.accounts.never}`,
    ]);
  });

  it("removes the account, pressed twice, sending its address", async () => {
    const remove = action();
    await render(<AccountFacts organisation={PAUSEAI_UK_ORGANISATION} account={ALEX} remove={remove.fn} />);
    // With timers faked, the seconds Confirm? waits for can't run out between the presses, however busy the machine.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    await userEvent.click(page.getByRole("button", { name: copy.remove }));
    expect(remove.sent).toHaveLength(0);
    await userEvent.click(page.getByRole("button", { name: accountsCopy.account.removeAgain }));
    await vi.waitFor(() => expect(remove.sent).toEqual([{ email: "alex@pauseai.uk" }]));
  });

  it("says under Remove why it's refused", async () => {
    const remove = action();
    remove.fn.mockResolvedValueOnce(refused("last-admin") as never);
    await render(<AccountFacts organisation={PAUSEAI_UK_ORGANISATION} account={ALEX} remove={remove.fn} />);
    await page.getByRole("button", { name: copy.remove }).click();
    await page.getByRole("button", { name: copy.removeAgain }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(accountsCopy.accounts.lastAdmin);
  });
});
