import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import AccountsNotice from "./AccountsNotice";
import { accountsCopy } from "./copy";

describe("AccountsNotice", () => {
  it("says nothing but after a removal", async () => {
    await render(<AccountsNotice notice="" />);
    expect(document.querySelector("[role=status]")!.textContent).toBe("");
  });

  it("says what removing an account leaves them, till its × closes it", async () => {
    await render(<AccountsNotice notice="removed" />);
    await expect.element(page.getByRole("status")).toHaveTextContent(accountsCopy.accounts.removeNote);
    await page.getByRole("button", { name: accountsCopy.accounts.closeRemoved }).click();
    expect(document.querySelector("[role=status]")!.textContent).toBe("");
  });
});
