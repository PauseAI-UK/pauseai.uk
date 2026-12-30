import { staffHref } from "@/lib/staff-links";
import type { Page } from "@playwright/test";
import { addStaffAccount, logInAsStaff, STAFF, staffEmail, WITH_SUPPORTERS } from "./login-steps";
import { BASE, expect, frame, story, test } from "./fixtures";
import { openBubble, reload, saved } from "./settle";
import type { Section } from "./report/frames";
import { addRowsTo } from "./rows";
import { accountHref } from "@/lib/accounts/list-search";
import { accountsCopy } from "@/app/(staff)/staff/_components/accounts/copy";
import { shellCopy } from "@/app/(staff)/staff/_components/shell/copy";
import { staffVocabulary } from "@/lib/staff-vocabulary";

export const section: Section = { name: "What you're notified about", part: "Staff pages", order: 141 };

// What each staff member is notified about, for each part of the site, and
// whether it's emailed to them: their own choices on Your account, and an
// admin's on a staff member's page. Each flow on its own database, where the
// admin is on All for every part, as the migrations put them, Jo for
// broadcasts and the waiting room, and Samuel for mailings and press
// (colleagues()).

const parts = shellCopy.nav.parts;
const copy = accountsCopy.notifications;

/** Jo, who can open Supporters, on All for broadcasts and the waiting room, and Samuel, on All for mailings and press. */
function colleagues(database: string) {
  addStaffAccount(database, "jo@pauseai.uk", WITH_SUPPORTERS);
  addStaffAccount(database, "samuel.whitlock@pauseai.uk", STAFF);
  addRowsTo(
    database,
    "deals_with",
    { part: "supporters/broadcasts" },
    { part: "supporters/waiting-room" },
    { email: "samuel.whitlock@pauseai.uk", part: "politicians/mailings" },
    { email: "samuel.whitlock@pauseai.uk", part: "outreach/press" },
  );
}

/** Gives this flow's staff member an account with `permissions`, then logs them in, landing on `to`. */
async function logIn(page: Page, database: string, permissions: string[], to: string) {
  addStaffAccount(database, staffEmail(), permissions);
  await logInAsStaff(page, BASE, staffEmail(), to);
}

/** The Notifications card, its row for a part, by name, its ticks, and its Save. */
function card(page: Page) {
  const notifications = page.getByRole("region", { name: copy.title });
  return {
    row: (part: string) => notifications.getByRole("row").filter({ hasText: part }),
    all: (part: string) => notifications.getByRole("checkbox", { name: copy.label(part) }),
    section: (name: string) => notifications.getByRole("checkbox", { name: copy.sectionLabel(name) }),
    email: (part: string) => notifications.getByRole("checkbox", { name: copy.emailLabel(part) }),
    emailFor: (part: string) => notifications.getByRole("checkbox", { name: copy.emailLabelFor(part) }),
    save: notifications.getByRole("button", { name: accountsCopy.accounts.save }),
  };
}

test("Choosing what you're notified about", async ({ page, flowDatabase }) => {
  story(
    "A staff member who can open Supporters, Politicians and Outreach, and Scheduled jobs, opens their own page. Under each section's heading, each part of the site they can open with notifications has a tick for All, a tick for Email, and who else gets all of it. They can't open Errors, so it's not there.",
  );
  colleagues(flowDatabase);
  await logIn(page, flowDatabase, WITH_SUPPORTERS, staffHref.me);
  const notifications = card(page);
  await expect(notifications.all(parts["outreach/events"])).not.toBeChecked();
  await expect(notifications.row(parts["admin/errors"])).toHaveCount(0);
  await frame(page, "Your account");

  story("The \"i\" beside a part's name lists the notifications in it, such as Broadcasts' templates and replies.");
  await openBubble(page.getByRole("button", { name: copy.kindsName(parts["supporters/broadcasts"]) }));
  await expect(page.getByText(copy.kindsHeading(parts["supporters/broadcasts"]), { exact: true })).toBeVisible();
  await frame(page, "What's in Broadcasts");
  await page.keyboard.press("Escape");
  await expect(page.getByText(copy.kindsHeading(parts["supporters/broadcasts"]), { exact: true })).toBeHidden();

  story(
    "They choose All for Events, and untick Email for Broadcasts, so those count in their sidebar without an email. They save, and reload.",
  );
  await notifications.all(parts["outreach/events"]).check();
  await notifications.email(parts["supporters/broadcasts"]).uncheck();
  await frame(page, "All for Events, Broadcasts not emailed");
  await notifications.save.click();
  await saved(notifications.save);
  await reload(page);
  await expect(card(page).all(parts["outreach/events"])).toBeChecked();
  await expect(card(page).email(parts["supporters/broadcasts"])).not.toBeChecked();
  await frame(page, "Saved, after a reload");

  story(
    "Outreach is theirs as a whole, so its heading has a tick for All too. Ticked, it covers every part of Outreach, a part added later too, and greys out its parts' ticks.",
  );
  await card(page).section(shellCopy.nav.sections.outreach).check();
  await expect(card(page).all(parts["outreach/press"])).toBeChecked();
  await expect(card(page).all(parts["outreach/press"])).toBeDisabled();
  await frame(page, "All of Outreach");
});

test("The last one on All can't leave it", async ({ page, flowDatabase }) => {
  story(
    "The admin is the only one on All for Scheduled jobs. On their own page they untick All for it, and save. It's refused, as nobody would be notified about a failed job.",
  );
  colleagues(flowDatabase);
  await logInAsStaff(page, BASE, "admin@pauseai.uk", staffHref.me);
  const notifications = card(page);
  await notifications.all(parts["admin/scheduled-jobs"]).uncheck();
  await notifications.save.click();
  await expect(page.getByText(accountsCopy.accounts.lastOnAll)).toBeVisible();
  await frame(page, "Refused, as the last one on All for Scheduled jobs");

  story(
    "They try to give up being an admin, on their own page in Staff accounts, by unticking Admin. As they're the only one, that's refused too, beside the button they pressed.",
  );
  await page.goto(`${BASE}${accountHref("admin@pauseai.uk")}`);
  const permissions = page.getByRole("region", { name: accountsCopy.account.permissionsTitle });
  await permissions.getByRole("checkbox", { name: shellCopy.nav.sections.admin, exact: true }).first().uncheck();
  await permissions.getByRole("button", { name: accountsCopy.accounts.save }).click();
  await expect(permissions.getByText(accountsCopy.accounts.lastAdmin)).toBeVisible();
  await frame(page, "Refused, as the last admin");
});

test("An admin sets who's notified about what", async ({ page, flowDatabase }) => {
  story("An admin opens Staff accounts. Beside what each person can open, it says what they're notified about all of.");
  colleagues(flowDatabase);
  await logIn(page, flowDatabase, ["admin"], staffHref.accounts);
  const samuel = page.getByRole("row").filter({ hasText: "samuel.whitlock@pauseai.uk" });
  await expect(samuel).toContainText(parts["outreach/press"]);
  await frame(page, "Staff accounts");

  story("They open Samuel's page, choose All for Events for him too, and untick Email for Press.");
  await samuel.getByRole("link", { name: "samuel.whitlock@pauseai.uk" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("samuel.whitlock@pauseai.uk");
  const notifications = card(page);
  await frame(page, "Samuel's page");
  await notifications.all(parts["outreach/events"]).check();
  await notifications.emailFor(parts["outreach/press"]).uncheck();
  await notifications.save.click();
  await saved(notifications.save);
  await reload(page);
  await expect(card(page).emailFor(parts["outreach/press"])).not.toBeChecked();
  await frame(page, "Samuel on All for Events, Press not emailed");

  story(
    "Back on the list, they open Jo's page and untick Supporters for her. She can't open Broadcasts or the waiting room any more, so their rows are greyed and she isn't notified about them; the admin is still on All for both.",
  );
  await page
    .getByRole("navigation", { name: staffVocabulary.breadcrumb })
    .getByRole("link", { name: accountsCopy.accounts.title })
    .click();
  await page.getByRole("link", { name: "jo@pauseai.uk" }).click();
  const permissions = page.getByRole("region", { name: accountsCopy.account.permissionsTitle });
  // The section's tick, the first of its name, as its first part shares it.
  const supporters = permissions
    .getByRole("checkbox", { name: shellCopy.nav.sections.supporters, exact: true })
    .first();
  await supporters.uncheck();
  await permissions.getByRole("button", { name: accountsCopy.accounts.save }).click();
  await expect(card(page).all(parts["supporters/broadcasts"])).not.toBeChecked();
  await expect(card(page).all(parts["supporters/broadcasts"])).toBeDisabled();
  await frame(page, "Jo without Supporters");

  story("Her choices are kept. Ticked again, she's on All for Broadcasts and the waiting room as before.");
  await supporters.check();
  await permissions.getByRole("button", { name: accountsCopy.accounts.save }).click();
  await expect(card(page).all(parts["supporters/broadcasts"])).toBeChecked();
  await expect(card(page).all(parts["supporters/waiting-room"])).toBeChecked();
  await frame(page, "Jo with Supporters again");
});
