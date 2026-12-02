import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { refused } from "@/lib/form-result";
import type { NotificationCategory } from "@/lib/email/notification-kinds";
import { action } from "@/tests/browser/staff";
import NotificationsCard from "./NotificationsCard";
import { RefusalPlace } from "../ui/ResultForm";
import { emailCopy } from "../email/copy";
import { accountsCopy } from "./copy";

const names = emailCopy.categories;
const copy = accountsCopy.notifications;

const others: Record<NotificationCategory, string[]> = {
  broadcasts: [],
  supporters: [],
  letters: ["sam@pauseai.uk", "kim@pauseai.uk"],
  events: [],
  press: ["admin@pauseai.uk"],
  technical: ["admin@pauseai.uk"],
};

/** A category's choices, Only mine (or None) and All. */
const choices = (category: NotificationCategory) => page.getByRole("radiogroup", { name: copy.label(names[category]) });
const choice = (category: NotificationCategory, label: string) =>
  choices(category).getByRole("radio", { name: label, exact: true });
/** A category's row's cells' words, as a wide screen shows them. */
const cells = (category: NotificationCategory) =>
  page
    .getByRole("row")
    .filter({ hasText: names[category] })
    .getByRole("cell")
    .all()
    .map((cell) => cell.element().textContent);
const saveButton = () => page.getByRole("button", { name: accountsCopy.accounts.save });

describe("NotificationsCard", () => {
  it("has a row for each category yours to deal with, saying who else gets all of it, and saves your choices and ticks", async () => {
    await page.viewport(1280, 800);
    const save = action();
    await render(
      <NotificationsCard
        allowed={["letters", "events", "press"]}
        dealsWith={["press"]}
        others={others}
        notEmailed={["events"]}
        save={save.fn}
      />,
    );
    await expect.element(page.getByText(copy.intro)).toBeVisible();
    await expect.element(page.getByText(copy.columns.whoElse)).toBeVisible();
    expect([...document.querySelectorAll("thead th")].map((th) => th.textContent)).toEqual([
      copy.columns.category,
      copy.columns.notified,
      copy.columns.whoElse,
      copy.columns.email,
    ]);
    expect(page.getByRole("radiogroup").all()).toHaveLength(3);
    // Letters can be your own, as a mailing you watch is; events can't, so its first choice is None.
    await expect.element(choice("letters", copy.choices.own)).toHaveAttribute("aria-checked", "true");
    await expect.element(choice("events", copy.choices.none)).toHaveAttribute("aria-checked", "true");
    await expect.element(choice("press", copy.choices.all)).toHaveAttribute("aria-checked", "true");
    // Who else gets all of each, or a dash for nobody.
    expect(cells("letters")[2]).toBe("sam@pauseai.uk, kim@pauseai.uk");
    expect(cells("events")[2]).toBe(copy.nobodyElse);
    const emailed = (category: NotificationCategory) =>
      page.getByRole("checkbox", { name: copy.emailLabel(names[category]) });
    await expect.element(emailed("letters")).toBeChecked();
    await expect.element(emailed("events")).not.toBeChecked();

    // Save is off till something differs from what's saved, and off again once it's put back.
    await expect.element(saveButton()).toBeDisabled();
    await emailed("letters").click();
    await expect.element(saveButton()).toBeEnabled();
    await emailed("letters").click();
    await expect.element(saveButton()).toBeDisabled();
    await choice("letters", copy.choices.all).click();
    await expect.element(saveButton()).toBeEnabled();
    await choice("press", copy.choices.none).click();
    await emailed("events").click();
    await emailed("press").click();
    await saveButton().click();
    await vi.waitFor(() =>
      expect(save.sent).toEqual([{ "category:letters": "on", "email:letters": "on", "email:events": "on" }]),
    );
  });

  it("shows an admin every category of a staff member's, All off where their permissions don't allow it, and whether it's emailed in words", async () => {
    await page.viewport(1280, 800);
    const save = action();
    await render(
      <NotificationsCard
        allowed={["letters", "events", "press"]}
        dealsWith={["letters"]}
        others={others}
        notEmailed={["letters"]}
        of="jo@pauseai.uk"
        save={save.fn}
      />,
    );
    await expect.element(page.getByText(copy.introFor)).toBeVisible();
    expect(page.getByRole("radiogroup").all()).toHaveLength(6);
    await expect.element(choice("technical", copy.choices.all)).toBeDisabled();
    await expect.element(choice("events", copy.choices.all)).toBeEnabled();
    expect(page.getByRole("checkbox").all()).toHaveLength(0);
    expect(cells("letters")[3]).toBe(copy.notEmailed);
    expect(cells("press")[3]).toBe(copy.emailed);
    await choice("events", copy.choices.all).click();
    await saveButton().click();
    await vi.waitFor(() =>
      expect(save.sent).toEqual([{ "category:letters": "on", "category:events": "on", email: "jo@pauseai.uk" }]),
    );
  });

  it("says under Save that the change would leave a category with nobody on All, keeping the choices", async () => {
    await render(
      <NotificationsCard
        allowed={["letters", "events", "press"]}
        dealsWith={["press"]}
        others={others}
        notEmailed={[]}
        save={() => Promise.resolve(refused("last"))}
      />,
    );
    await choice("press", copy.choices.none).click();
    await saveButton().click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(accountsCopy.accounts.lastOnAll);
    await expect.element(choice("press", copy.choices.none)).toHaveAttribute("aria-checked", "true");
  });

  it("on a phone, says who else gets all of a category under its name, with no headings", async () => {
    await page.viewport(390, 800);
    await render(
      <NotificationsCard
        allowed={["letters", "events"]}
        dealsWith={[]}
        others={others}
        notEmailed={[]}
        save={action().fn}
      />,
    );
    await expect.element(page.getByText(copy.columns.whoElse)).not.toBeVisible();
    expect(cells("letters")[0]).toBe(`${names.letters}sam@pauseai.uk, kim@pauseai.uk`);
    expect(cells("events")[0]).toBe(`${names.events}${copy.nobodyElse}`);
    // The email tick has the column's heading beside it, and its own name for a screen reader.
    expect(page.getByRole("row").filter({ hasText: names.letters }).element().textContent).toContain(
      copy.columns.email,
    );
    await expect
      .element(page.getByRole("checkbox", { name: copy.emailLabel(names.letters), exact: true }))
      .toBeVisible();
  });

  it("says at the top of the page that the account has gone since it loaded", async () => {
    await render(
      <RefusalPlace>
        <NotificationsCard
          allowed={["letters"]}
          dealsWith={[]}
          others={others}
          notEmailed={[]}
          of="jo@pauseai.uk"
          save={() => Promise.resolve(refused("gone"))}
        />
      </RefusalPlace>,
    );
    await choice("letters", copy.choices.all).click();
    await saveButton().click();
    const alert = page.getByRole("alert");
    await expect.element(alert).toHaveTextContent(accountsCopy.account.gone);
    expect(saveButton().element().closest("form")!.contains(alert.element())).toBe(false);
  });
});
