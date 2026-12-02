import type { Page } from "@playwright/test";
import { runSql } from "@/scripts/fresh-database.mjs";
import { addStaffAccount, logInAsStaff } from "./login-steps";
import { BASE, expect, frame, story, test } from "./fixtures";
import { openBubble, reload } from "./settle";
import type { Section } from "./report/frames";
import { accountsCopy } from "@/app/(staff)/staff/_components/accounts/copy";
import { emailCopy } from "@/app/(staff)/staff/_components/email/copy";
import { staffVocabulary } from "@/lib/staff-vocabulary";

export const section: Section = { name: "What you're notified about", part: "Staff pages", order: 141 };

// What each staff member is notified about, for each part of the site, and
// whether it's emailed to them: their own choices on Your account, and an
// admin's on a staff member's page. Each flow on its own database, where the
// admin is on All for every part, as the migration puts them, Jo for
// broadcasts and the waiting room, and Samuel for mailings and press
// (colleagues()).

const staffEmail = () => `staff-${test.info().testId.replace(/\W/g, "").slice(-8)}@pauseai.uk`;
const categories = emailCopy.categories;
const copy = accountsCopy.notifications;

/** Jo, who can see supporters, on All for broadcasts and the waiting room, and Samuel, on All for mailings and press. */
function colleagues(database: string) {
  addStaffAccount(database, "jo@pauseai.uk", ["supporters"]);
  addStaffAccount(database, "samuel.whitlock@pauseai.uk", []);
  runSql(
    database,
    `INSERT INTO deals_with (email, category) VALUES ('jo@pauseai.uk', 'broadcasts'), ('jo@pauseai.uk', 'waiting-room'),
       ('samuel.whitlock@pauseai.uk', 'mailings'), ('samuel.whitlock@pauseai.uk', 'press')`,
  );
}

/** Gives this flow's staff member an account with `permissions`, then logs them in, landing on `to`. */
async function logIn(page: Page, database: string, permissions: string[], to: string) {
  addStaffAccount(database, staffEmail(), permissions);
  await logInAsStaff(page, BASE, staffEmail(), to);
}

/** The Notifications card, its row for `category`, and its Save. */
function card(page: Page) {
  const notifications = page.getByRole("region", { name: copy.title });
  return {
    row: (category: string) => notifications.getByRole("row").filter({ hasText: category }),
    choose: (category: string, choice: string) =>
      notifications.getByRole("radiogroup", { name: copy.label(category) }).getByRole("radio", { name: choice }),
    email: (category: string) => notifications.getByRole("checkbox", { name: copy.emailLabel(category) }),
    emailFor: (category: string) => notifications.getByRole("checkbox", { name: copy.emailLabelFor(category) }),
    save: notifications.getByRole("button", { name: accountsCopy.accounts.save }),
  };
}

test("Choosing what you're notified about", async ({ page, flowDatabase }) => {
  story(
    "A staff member who can see supporters opens their own page. For each part of the site they can open, it says whether they're notified about only their own of it or all of it, who else gets all of it, and whether it's emailed. Technical things need the admin permission, so they're not there.",
  );
  colleagues(flowDatabase);
  await logIn(page, flowDatabase, ["supporters"], "/staff/me");
  const notifications = card(page);
  await expect(notifications.choose(categories.events, copy.choices.none)).toHaveAttribute("aria-checked", "true");
  await expect(notifications.row(categories.technical)).toHaveCount(0);
  await frame(page, "Your account");

  story(
    'The "i" beside a part\'s name lists the notifications in it. A blocked address is in both Campaigns and Mailings.',
  );
  await openBubble(page.getByRole("button", { name: copy.kindsName(categories.campaigns) }));
  await expect(page.getByText(copy.kindsHeading(categories.campaigns))).toBeVisible();
  await frame(page, "What's in Campaigns");
  await page.keyboard.press("Escape");
  await expect(page.getByText(copy.kindsHeading(categories.campaigns))).toBeHidden();

  story(
    "They choose All for Events, and untick Email for Broadcasts, so those count in their sidebar without an email. They save, and reload.",
  );
  await notifications.choose(categories.events, copy.choices.all).click();
  await notifications.email(categories.broadcasts).uncheck();
  await frame(page, "All for Events, Broadcasts not emailed");
  await notifications.save.click();
  await expect(notifications.save).toBeDisabled();
  await reload(page);
  await expect(card(page).choose(categories.events, copy.choices.all)).toHaveAttribute("aria-checked", "true");
  await expect(card(page).email(categories.broadcasts)).not.toBeChecked();
  await frame(page, "Saved, after a reload");
});

test("The last one on All can't leave it", async ({ page, flowDatabase }) => {
  story(
    "The admin is the only one on All for technical things. On their own page they choose None for them, and save. It's refused, as nobody would be notified about a failed job.",
  );
  colleagues(flowDatabase);
  await logInAsStaff(page, BASE, "admin@pauseai.uk", "/staff/me");
  const notifications = card(page);
  await notifications.choose(categories.technical, copy.choices.none).click();
  await notifications.save.click();
  await expect(page.getByText(accountsCopy.accounts.lastOnAll)).toBeVisible();
  await frame(page, "Refused, as the last one on All for technical things");
});

test("An admin sets who's notified about what", async ({ page, flowDatabase }) => {
  story("An admin opens Staff accounts. Beside each person's permissions, it says what they're notified about all of.");
  colleagues(flowDatabase);
  await logIn(page, flowDatabase, ["admin"], "/staff/accounts");
  const samuel = page.getByRole("row").filter({ hasText: "samuel.whitlock@pauseai.uk" });
  await expect(samuel).toContainText(categories.press);
  await frame(page, "Staff accounts");

  story("They open Samuel's page, choose All for Events for him too, and untick Email for Press.");
  await samuel.getByRole("link", { name: "samuel.whitlock@pauseai.uk" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("samuel.whitlock@pauseai.uk");
  const notifications = card(page);
  await frame(page, "Samuel's page");
  await notifications.choose(categories.events, copy.choices.all).click();
  await notifications.emailFor(categories.press).uncheck();
  await notifications.save.click();
  await expect(notifications.save).toBeDisabled();
  await reload(page);
  await expect(card(page).emailFor(categories.press)).not.toBeChecked();
  await frame(page, "Samuel on All for Events, Press not emailed");

  story(
    "Back on the list, they open Jo's page and untick her supporters permission. She couldn't open the pages of broadcasts or the waiting room any more, so she's taken off All for them; the admin is still on All for both.",
  );
  await page
    .getByRole("navigation", { name: staffVocabulary.breadcrumb })
    .getByRole("link", { name: accountsCopy.accounts.title })
    .click();
  await page.getByRole("link", { name: "jo@pauseai.uk" }).click();
  const permissions = page.getByRole("region", { name: accountsCopy.account.permissionsTitle });
  await permissions.getByRole("checkbox", { name: accountsCopy.accounts.names.supporters, exact: true }).uncheck();
  await permissions.getByRole("button", { name: accountsCopy.accounts.save }).click();
  await expect(card(page).choose(categories.broadcasts, copy.choices.all)).toHaveAttribute("aria-checked", "false");
  await expect(card(page).choose(categories.broadcasts, copy.choices.all)).toBeDisabled();
  await frame(page, "Jo without supporters, on All for nothing");
});
