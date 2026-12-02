import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { action } from "@/tests/browser/staff";
import AccountPermissions from "./AccountPermissions";
import { accountsCopy } from "./copy";

const copy = accountsCopy.accounts;

describe("AccountPermissions", () => {
  it("ticks each permission they have, says what each opens, and saves their address and what's ticked once it differs", async () => {
    const save = action();
    await render(<AccountPermissions email="alex@pauseai.uk" permissions={["supporters"]} save={save.fn} />);
    const card = page.getByRole("region", { name: accountsCopy.account.permissionsTitle });
    expect(card.element().textContent).toContain(`${copy.names.supporters}${copy.opens.supporters}`);
    expect(card.element().textContent).toContain(`${copy.names.admin}${copy.opens.admin}`);
    const supporters = page.getByRole("checkbox", { name: copy.names.supporters });
    const admin = page.getByRole("checkbox", { name: copy.names.admin });
    await expect.element(supporters).toBeChecked();
    await expect.element(admin).not.toBeChecked();
    const saveButton = page.getByRole("button", { name: copy.save });
    await expect.element(saveButton).toBeDisabled();
    await admin.click();
    await expect.element(saveButton).toBeEnabled();
    await admin.click();
    await expect.element(saveButton).toBeDisabled();
    await supporters.click();
    await admin.click();
    await saveButton.click();
    await vi.waitFor(() => expect(save.sent).toEqual([{ email: "alex@pauseai.uk", "permission:admin": "on" }]));
  });

  it("shows Supporters ticked and greyed while Admin is, as admin brings it", async () => {
    await render(<AccountPermissions email="alex@pauseai.uk" permissions={[]} save={action().fn} />);
    const supporters = page.getByRole("checkbox", { name: copy.names.supporters });
    await expect.element(supporters).not.toBeChecked();
    await page.getByRole("checkbox", { name: copy.names.admin }).click();
    await expect.element(supporters).toBeChecked();
    await expect.element(supporters).toBeDisabled();
    await page.getByRole("checkbox", { name: copy.names.admin }).click();
    await expect.element(supporters).not.toBeChecked();
    await expect.element(supporters).toBeEnabled();
  });

  it("says under Save when saving fails, keeping the ticks", async () => {
    const save = action();
    save.fn.mockRejectedValueOnce(Object.assign(new Error("The server threw"), { digest: "1" }));
    await render(<AccountPermissions email="alex@pauseai.uk" permissions={[]} save={save.fn} />);
    await page.getByRole("checkbox", { name: copy.names.admin }).click();
    await page.getByRole("button", { name: copy.save }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(staffVocabulary.notDone);
    await expect.element(page.getByRole("checkbox", { name: copy.names.admin })).toBeChecked();
  });
});
