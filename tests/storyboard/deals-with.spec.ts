import type { Page } from "@playwright/test";
import { runSql } from "@/scripts/fresh-database.mjs";
import { addStaffAccount, logInAsStaff } from "./login-steps";
import { BASE, expect, frame, story, test } from "./fixtures";
import { openBubble, reload } from "./settle";
import type { Section } from "./report/frames";
import { accountsCopy } from "@/app/(staff)/staff/_components/accounts/copy";
import { emailCopy } from "@/app/(staff)/staff/_components/email/copy";
import { staffMemberText } from "@/lib/staff-member";

export const section: Section = { name: "What you deal with", part: "Staff pages", order: 141 };

// Who deals with each category of notification, and what's emailed to each
// person: their own choices on Your account, and an admin's on Accounts.
// Each flow on its own database, where Jo deals with broadcasts and
// supporters, Samuel with letters and press, and nobody with events or
// technical things, which go to the admins (colleagues()).

const staffEmail = () => `staff-${test.info().testId.replace(/\W/g, "").slice(-8)}@pauseai.uk`;
const categories = emailCopy.categories;

/** The admins in a flow where this flow's staff member is one, as the accounts page lists them, by address. */
const admins = () => ["admin@pauseai.uk", staffEmail()].map(staffMemberText);

/** Jo, who can see supporters and deals with broadcasts and supporters, and Samuel, who deals with letters and press. */
function colleagues(database: string) {
  addStaffAccount(database, "jo@pauseai.uk", ["supporters"]);
  addStaffAccount(database, "samuel.whitlock@pauseai.uk", []);
  runSql(
    database,
    `INSERT INTO deals_with (email, category) VALUES ('jo@pauseai.uk', 'broadcasts'), ('jo@pauseai.uk', 'supporters'),
       ('samuel.whitlock@pauseai.uk', 'letters'), ('samuel.whitlock@pauseai.uk', 'press')`,
  );
}

/** Gives this flow's staff member an account with `permissions`, then logs them in, landing on `to`. */
async function logIn(page: Page, database: string, permissions: string[], to: string) {
  addStaffAccount(database, staffEmail(), permissions);
  await logInAsStaff(page, BASE, staffEmail(), to);
}

test("Choosing what you deal with", async ({ page, flowDatabase }) => {
  story(
    "A staff member who can see supporters opens their own page. Under what they're logged in on and their Gmail, it lists the categories they can deal with, each with who else deals with it, and what's emailed to them for each. Technical things need the admin permission, so they're not there.",
  );
  colleagues(flowDatabase);
  await logIn(page, flowDatabase, ["supporters"], "/staff/me");
  const dealing = page.getByRole("list", { name: accountsCopy.dealsWith.title });
  await expect(dealing.getByRole("checkbox")).toHaveCount(5);
  await expect(dealing.getByRole("listitem").filter({ hasText: categories.events })).toContainText(
    accountsCopy.dealsWith.nobody(staffMemberText("admin@pauseai.uk")),
  );
  await frame(page, "Your account");

  story("They tick Events, which nobody deals with, and save. Everything about events is now theirs.");
  await dealing.getByRole("checkbox", { name: categories.events }).check();
  const dealsForm = page.locator("form").filter({ has: dealing });
  await dealsForm.getByRole("button", { name: accountsCopy.accounts.save }).click();
  await expect(dealsForm.getByRole("button", { name: accountsCopy.accounts.save })).toBeDisabled();
  await expect(dealing.getByRole("listitem").filter({ hasText: categories.events })).not.toContainText(
    accountsCopy.dealsWith.nobody(staffMemberText("admin@pauseai.uk")),
  );
  await frame(page, "Events ticked and saved");

  story("They'd rather not be emailed about broadcasts at all, and pick Nothing for them.");
  const byEmail = page.getByRole("list", { name: accountsCopy.byEmail.title });
  await byEmail
    .getByRole("radiogroup", { name: accountsCopy.byEmail.label(categories.broadcasts) })
    .getByRole("radio", { name: accountsCopy.byEmail.choices.nothing })
    .click();
  const emailForm = page.locator("form").filter({ has: byEmail });
  await emailForm.getByRole("button", { name: accountsCopy.accounts.save }).click();
  await expect(emailForm.getByRole("button", { name: accountsCopy.accounts.save })).toBeDisabled();
  await reload(page);
  await expect(
    page
      .getByRole("radiogroup", { name: accountsCopy.byEmail.label(categories.broadcasts) })
      .getByRole("radio", { name: accountsCopy.byEmail.choices.nothing }),
  ).toHaveAttribute("aria-checked", "true");
  await frame(page, "Nothing emailed about broadcasts, after a reload");
});

test("An admin sets who deals with what", async ({ page, flowDatabase }) => {
  story(
    "An admin opens the accounts page. Beside each person's permissions, it says what they deal with, and over the table, the categories nobody deals with, and the admins they go to.",
  );
  colleagues(flowDatabase);
  await logIn(page, flowDatabase, ["admin"], "/staff/accounts");
  await expect(
    page.getByText(accountsCopy.accounts.nobodyDealsWith([categories.events, categories.technical], admins())),
  ).toBeVisible();
  await frame(page, "The accounts page");

  story("They give Samuel events to deal with as well as letters and press.");
  const samuel = page.getByRole("row").filter({ hasText: "samuel.whitlock@pauseai.uk" });
  const editor = await openBubble(samuel.getByRole("button", { name: accountsCopy.accounts.edit }));
  await editor.getByRole("checkbox", { name: categories.events }).check();
  await frame(page, "Edit on Samuel's row, Events ticked");
  await editor.getByRole("button", { name: accountsCopy.accounts.save }).click();
  await expect(samuel.getByRole("cell").nth(2)).toContainText(categories.events);
  await expect(page.getByText(accountsCopy.accounts.nobodyDealsWith([categories.technical], admins()))).toBeVisible();
  await frame(page, "Samuel deals with events, and only technical things go to the admins");

  story(
    "They untick Jo's supporters permission. Jo couldn't open the pages of broadcasts or supporters any more, so those are unticked and can't be ticked. Saved, nobody deals with them now.",
  );
  const jo = page.getByRole("row").filter({ hasText: "jo@pauseai.uk" });
  const permissions = await openBubble(jo.getByRole("button", { name: accountsCopy.accounts.edit }));
  await permissions.getByRole("checkbox", { name: accountsCopy.accounts.names.supporters, exact: true }).uncheck();
  await expect(permissions.getByRole("checkbox", { name: categories.broadcasts })).toBeDisabled();
  await frame(page, "Edit on Jo's row, Supporters unticked");
  await permissions.getByRole("button", { name: accountsCopy.accounts.save }).click();
  await expect(jo.getByRole("cell").nth(2)).not.toContainText(categories.broadcasts);
  await expect(
    page.getByText(
      accountsCopy.accounts.nobodyDealsWith(
        [categories.broadcasts, categories.supporters, categories.technical],
        admins(),
      ),
    ),
  ).toBeVisible();
  await frame(page, "Jo without supporters, dealing with nothing");
});
