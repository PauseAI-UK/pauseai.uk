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
  "waiting-room": [],
  campaigns: [],
  mailings: ["sam@pauseai.uk", "kim@pauseai.uk"],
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
        allowed={["mailings", "events", "press"]}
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
    // Mailings can be your own, as a mailing you watch is; events can't, so its first choice is None.
    await expect.element(choice("mailings", copy.choices.own)).toHaveAttribute("aria-checked", "true");
    await expect.element(choice("events", copy.choices.none)).toHaveAttribute("aria-checked", "true");
    await expect.element(choice("press", copy.choices.all)).toHaveAttribute("aria-checked", "true");
    // Who else gets all of each, or a dash for nobody.
    expect(cells("mailings")[2]).toBe("sam@pauseai.uk, kim@pauseai.uk");
    expect(cells("events")[2]).toBe(copy.nobodyElse);
    const emailed = (category: NotificationCategory) =>
      page.getByRole("checkbox", { name: copy.emailLabel(names[category]) });
    await expect.element(emailed("mailings")).toBeChecked();
    await expect.element(emailed("events")).not.toBeChecked();

    // Save is off till something differs from what's saved, and off again once it's put back.
    await expect.element(saveButton()).toBeDisabled();
    await emailed("mailings").click();
    await expect.element(saveButton()).toBeEnabled();
    await emailed("mailings").click();
    await expect.element(saveButton()).toBeDisabled();
    await choice("mailings", copy.choices.all).click();
    await expect.element(saveButton()).toBeEnabled();
    await choice("press", copy.choices.none).click();
    await emailed("events").click();
    await emailed("press").click();
    await saveButton().click();
    await vi.waitFor(() =>
      expect(save.sent).toEqual([{ "category:mailings": "on", "email:mailings": "on", "email:events": "on" }]),
    );
  });

  it("shows an admin every category of a staff member's, All and Email off where their permissions don't allow it, and saves both", async () => {
    await page.viewport(1280, 800);
    const save = action();
    await render(
      <NotificationsCard
        allowed={["mailings", "events", "press"]}
        dealsWith={["mailings"]}
        others={others}
        notEmailed={["mailings"]}
        of="jo@pauseai.uk"
        save={save.fn}
      />,
    );
    await expect.element(page.getByText(copy.introFor)).toBeVisible();
    expect(page.getByRole("radiogroup").all()).toHaveLength(7);
    await expect.element(choice("technical", copy.choices.all)).toBeDisabled();
    await expect.element(choice("events", copy.choices.all)).toBeEnabled();
    const emailed = (category: NotificationCategory) =>
      page.getByRole("checkbox", { name: copy.emailLabelFor(names[category]) });
    expect(page.getByRole("checkbox").all()).toHaveLength(7);
    await expect.element(emailed("mailings")).not.toBeChecked();
    await expect.element(emailed("press")).toBeChecked();
    await expect.element(emailed("technical")).toBeDisabled();
    await expect.element(emailed("press")).toBeEnabled();
    await choice("events", copy.choices.all).click();
    await emailed("mailings").click();
    await emailed("press").click();
    await saveButton().click();
    // Email is sent for the categories their permissions allow, ticked.
    await vi.waitFor(() =>
      expect(save.sent).toEqual([
        {
          "category:mailings": "on",
          "category:events": "on",
          email: "jo@pauseai.uk",
          "email:mailings": "on",
          "email:events": "on",
        },
      ]),
    );
  });

  it('lists what\'s in a part in a bubble from the "i" after its name', async () => {
    await render(
      <NotificationsCard
        allowed={["campaigns", "events"]}
        dealsWith={[]}
        others={others}
        notEmailed={[]}
        save={action().fn}
      />,
    );
    await page.getByRole("button", { name: copy.kindsName(names.campaigns) }).click();
    await expect.element(page.getByText(copy.kindsHeading(names.campaigns))).toBeVisible();
    // A blocked address is in campaigns, and in mailings too.
    expect([...document.querySelectorAll("[popover]:popover-open li")].map((item) => item.textContent)).toEqual([
      emailCopy.kinds["address-blocked"],
      emailCopy.kinds["campaign-replies"],
    ]);
  });

  it("shows the choices the page sends it anew, as after a permission taken takes someone off All", async () => {
    const card = (dealsWith: NotificationCategory[]) => (
      <NotificationsCard
        allowed={["mailings", "events"]}
        dealsWith={dealsWith}
        others={others}
        notEmailed={[]}
        of="jo@pauseai.uk"
        save={action().fn}
      />
    );
    const { rerender } = await render(card(["events"]));
    await expect.element(choice("events", copy.choices.all)).toHaveAttribute("aria-checked", "true");
    await rerender(card([]));
    await expect.element(choice("events", copy.choices.none)).toHaveAttribute("aria-checked", "true");
    await expect.element(saveButton()).toBeDisabled();
  });

  it("says under Save that the change would leave a category with nobody on All, keeping the choices", async () => {
    await render(
      <NotificationsCard
        allowed={["mailings", "events", "press"]}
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
        allowed={["mailings", "events"]}
        dealsWith={[]}
        others={others}
        notEmailed={[]}
        save={action().fn}
      />,
    );
    await expect.element(page.getByText(copy.columns.whoElse)).not.toBeVisible();
    // Under the part's name, and its "i".
    const under = (category: NotificationCategory) =>
      page.getByRole("row").filter({ hasText: names[category] }).getByRole("cell").first().element().lastElementChild!;
    expect(under("mailings").textContent).toBe("sam@pauseai.uk, kim@pauseai.uk");
    expect((under("mailings") as HTMLElement).checkVisibility()).toBe(true);
    expect(under("events").textContent).toBe(copy.nobodyElse);
    // The email tick has the column's heading beside it, and its own name for a screen reader.
    expect(page.getByRole("row").filter({ hasText: names.mailings }).element().textContent).toContain(
      copy.columns.email,
    );
    await expect
      .element(page.getByRole("checkbox", { name: copy.emailLabel(names.mailings), exact: true }))
      .toBeVisible();
  });

  it("says at the top of the page that the account has gone since it loaded", async () => {
    await render(
      <RefusalPlace>
        <NotificationsCard
          allowed={["mailings"]}
          dealsWith={[]}
          others={others}
          notEmailed={[]}
          of="jo@pauseai.uk"
          save={() => Promise.resolve(refused("gone"))}
        />
      </RefusalPlace>,
    );
    await choice("mailings", copy.choices.all).click();
    await saveButton().click();
    const alert = page.getByRole("alert");
    await expect.element(alert).toHaveTextContent(accountsCopy.account.gone);
    expect(saveButton().element().closest("form")!.contains(alert.element())).toBe(false);
  });
});
