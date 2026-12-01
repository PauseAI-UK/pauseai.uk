import { staffMemberText } from "@/lib/staff-member";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import type { NotificationCategory } from "@/lib/email/notification-kinds";
import { action } from "@/tests/browser/staff";
import { ByEmailCard, DealsWithCard } from "./NotificationChoices";
import { emailCopy } from "../email/copy";
import { accountsCopy } from "./copy";

const names = emailCopy.categories;

const nobody: Record<NotificationCategory, string[]> = {
  broadcasts: [],
  supporters: [],
  letters: ["sam@pauseai.uk", "kim@pauseai.uk"],
  press: [],
  events: [],
  technical: [],
};

describe("DealsWithCard", () => {
  it("ticks what you deal with, says who else does or that nobody does, and saves what's ticked", async () => {
    const save = action();
    await render(
      <DealsWithCard
        categories={["letters", "press", "events"]}
        dealsWith={["press"]}
        others={nobody}
        admins={["admin@pauseai.uk"]}
        save={save.fn}
      />,
    );
    const copy = accountsCopy.dealsWith;
    const row = (category: NotificationCategory) =>
      page.getByRole("listitem").filter({ hasText: names[category] }).element().textContent;
    // Others deal with letters; nobody else with press, which you do; nobody at all with events.
    expect(row("letters")).toContain(copy.others("sam@pauseai.uk, kim@pauseai.uk"));
    expect(row("press")).not.toContain(copy.nobody(staffMemberText("admin@pauseai.uk")));
    expect(row("events")).toContain(copy.nobody(staffMemberText("admin@pauseai.uk")));
    await expect.element(page.getByRole("checkbox", { name: names.press })).toBeChecked();
    const saveButton = page.getByRole("button", { name: accountsCopy.accounts.save });
    // Save is off till a tick differs from what's saved.
    await expect.element(saveButton).toBeDisabled();
    await page.getByRole("checkbox", { name: names.events }).click();
    await expect.element(saveButton).toBeEnabled();
    // Ticked, nobody else's events say nothing of nobody.
    expect(row("events")).not.toContain(copy.nobody(staffMemberText("admin@pauseai.uk")));
    await page.getByRole("checkbox", { name: names.press }).click();
    await saveButton.click();
    await vi.waitFor(() => expect(save.sent).toEqual([{ "category:events": "on" }]));
  });
});

describe("ByEmailCard", () => {
  it("picks what's emailed for each category, saying what must reach you anyway, and saves every choice", async () => {
    const save = action();
    await render(
      <ByEmailCard
        categories={["letters", "events", "technical"]}
        settings={{
          broadcasts: "yours",
          supporters: "yours",
          letters: "yours",
          press: "yours",
          events: "nothing",
          technical: "yours",
        }}
        dealsWith={["letters", "events"]}
        mustReach={["letters", "technical"]}
        save={save.fn}
      />,
    );
    const copy = accountsCopy.byEmail;
    const row = (category: NotificationCategory) => page.getByRole("listitem").filter({ hasText: names[category] });
    // Only letters both is yours to deal with and has something that must reach you.
    expect(row("letters").element().textContent).toContain(copy.mustReach);
    expect(row("events").element().textContent).not.toContain(copy.mustReach);
    expect(row("technical").element().textContent).not.toContain(copy.mustReach);
    const choice = (category: NotificationCategory, value: keyof typeof copy.choices) =>
      page
        .getByRole("radiogroup", { name: copy.label(names[category]) })
        .getByRole("radio", { name: copy.choices[value] });
    await expect.element(choice("events", "nothing")).toHaveAttribute("aria-checked", "true");
    const saveButton = page.getByRole("button", { name: accountsCopy.accounts.save });
    await expect.element(saveButton).toBeDisabled();
    await choice("technical", "everything").click();
    await expect.element(saveButton).toBeEnabled();
    await saveButton.click();
    await vi.waitFor(() =>
      expect(save.sent).toEqual([
        { "email:letters": "yours", "email:events": "nothing", "email:technical": "everything" },
      ]),
    );
  });
});
