import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { refused } from "@/lib/form-result";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { action } from "@/tests/browser/staff";
import { shellCopy } from "../shell/copy";
import AccountPermissions from "./AccountPermissions";
import { accountsCopy } from "./copy";

const nav = shellCopy.nav;
/** A section's tick: the first of its name, as its first part may share it. */
const tick = (name: string) => page.getByRole("checkbox", { name, exact: true }).first();

describe("AccountPermissions", () => {
  it("ticks each section and part they have, and saves their address and what's ticked once it differs", async () => {
    const save = action();
    await render(
      <AccountPermissions email="sam@pauseai.uk" permissions={["outreach", "politicians/asks"]} save={save.fn} />,
    );
    await expect.element(page.getByRole("region", { name: accountsCopy.account.permissionsTitle })).toBeVisible();
    await expect.element(tick(nav.sections.outreach)).toBeChecked();
    await expect.element(tick(nav.parts["politicians/asks"])).toBeChecked();
    await expect.element(tick(nav.sections.politicians)).not.toBeChecked();
    // Each part is in its section's group, so a part named as its section is told apart.
    await expect
      .element(
        page
          .getByRole("group", { name: nav.sections.politicians })
          .getByRole("checkbox", { name: nav.parts["politicians/people"] }),
      )
      .not.toBeChecked();
    await expect.element(tick(nav.parts["politicians/mailings"])).not.toBeChecked();
    const saveButton = page.getByRole("button", { name: accountsCopy.accounts.save });
    await expect.element(saveButton).toBeDisabled();
    await tick(nav.parts["supporters/waiting-room"]).click();
    await expect.element(saveButton).toBeEnabled();
    await tick(nav.parts["supporters/waiting-room"]).click();
    await expect.element(saveButton).toBeDisabled();
    await tick(nav.parts["supporters/waiting-room"]).click();
    await tick(nav.sections.outreach).click();
    await tick(nav.parts["outreach/press"]).click();
    await saveButton.click();
    await vi.waitFor(() =>
      expect(save.sent).toEqual([
        {
          email: "sam@pauseai.uk",
          "permission:supporters/waiting-room": "on",
          "permission:politicians/asks": "on",
          "permission:outreach/press": "on",
        },
      ]),
    );
  });

  it("shows a section's parts ticked and greyed while the section is, sending the section alone, and their own ticks after", async () => {
    const save = action();
    await render(<AccountPermissions email="sam@pauseai.uk" permissions={["outreach/press"]} save={save.fn} />);
    const press = tick(nav.parts["outreach/press"]);
    const events = tick(nav.parts["outreach/events"]);
    await tick(nav.sections.outreach).click();
    await expect.element(events).toBeChecked();
    await expect.element(events).toBeDisabled();
    await tick(nav.sections.outreach).click();
    await expect.element(events).not.toBeChecked();
    await expect.element(events).toBeEnabled();
    await expect.element(press).toBeChecked();
    await tick(nav.sections.outreach).click();
    await page.getByRole("button", { name: accountsCopy.accounts.save }).click();
    await vi.waitFor(() => expect(save.sent).toEqual([{ email: "sam@pauseai.uk", "permission:outreach": "on" }]));
  });

  it("says under Save why a change is refused, keeping the ticks", async () => {
    const save = action();
    await render(<AccountPermissions email="sam@pauseai.uk" permissions={["admin"]} save={save.fn} />);
    for (const [reason, words] of [
      ["last-admin", accountsCopy.accounts.lastAdmin],
      ["last", accountsCopy.accounts.lastOnAll],
    ] as const) {
      save.fn.mockResolvedValueOnce(refused(reason) as never);
      if (reason === "last-admin") await tick(nav.sections.admin).click();
      await page.getByRole("button", { name: accountsCopy.accounts.save }).click();
      await expect.element(page.getByRole("alert")).toHaveTextContent(words);
      await expect.element(tick(nav.sections.admin)).not.toBeChecked();
    }
  });

  it("says under Save when saving fails, keeping the ticks", async () => {
    const save = action();
    save.fn.mockRejectedValueOnce(Object.assign(new Error("The server threw"), { digest: "1" }));
    await render(<AccountPermissions email="sam@pauseai.uk" permissions={[]} save={save.fn} />);
    await tick(nav.sections.admin).click();
    await page.getByRole("button", { name: accountsCopy.accounts.save }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(staffVocabulary.notDone);
    await expect.element(tick(nav.sections.admin)).toBeChecked();
  });
});
