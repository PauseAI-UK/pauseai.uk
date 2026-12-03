// Logging staff in, for the flows of the staff pages: each flow's own staff
// address, its account, and the fixture build's dev login. The staff-login
// section logs in with Google itself.
import type { Page } from "@playwright/test";
import { DEV_LOGIN_PATH, NEXT_PARAM } from "@/lib/accounts/session";
import type { NotificationCategory } from "@/lib/email/notification-kinds";
import { runSql } from "@/scripts/fresh-database.mjs";
import { emailCopy } from "@/app/(staff)/staff/_components/email/copy";
import { BASE, test } from "./fixtures";
import { openBubble } from "./settle";

/** This flow's own staff address: flows run alongside each other, and share the outbox. Short, as real ones are. */
export const staffEmail = () => `staff-${test.info().testId.replace(/\W/g, "").slice(-8)}@pauseai.uk`;

/**
 * Each of `people`, a staff address and why they started, watching
 * mailing `mailing` (a broadcast is one), as acting on it on the site leaves
 * them: for a broadcast or mailing a flow makes in the database. Each gets a
 * staff account if they've none, as only staff watch, with the supporters
 * permission, which making or scheduling a broadcast takes.
 */
export function watchedBy(database: string, mailing: string, people: [email: string, why: string][]) {
  const rows = people.map(([email, why]) => `('${email}', '${why}')`).join(", ");
  runSql(
    database,
    `INSERT INTO staff_accounts (email, permissions, added_by)
     SELECT email, '{supporters}', 'admin@pauseai.uk' FROM (VALUES ${rows}) w (email, why)
     ON CONFLICT DO NOTHING;
     INSERT INTO watchers (mailing_id, email, why) SELECT ${mailing}, email, why FROM (VALUES ${rows}) w (email, why)
     ON CONFLICT DO NOTHING`,
  );
}

/**
 * Gives `email` a staff account in a flow's database, with `permissions`,
 * as an admin would on /staff/accounts. Logging in without one makes one
 * with no permissions.
 */
export function addStaffAccount(database: string, email: string, permissions: string[] = []) {
  const list = `{${permissions.join(",")}}`;
  runSql(
    database,
    `INSERT INTO staff_accounts (email, permissions, added_by) VALUES ('${email}', '${list}', 'admin@pauseai.uk')
     ON CONFLICT (email) DO UPDATE SET permissions = '${list}'`,
  );
}

/**
 * Logs in on `base` as `email` with the fixture build's dev login
 * (app/(staff)/staff/api/dev-login): a session at once, which logging in
 * with Google would have given. Given `to`, a staff page, the page lands
 * there, as a login asked for from it does; without, it stays where it was,
 * for the flow to open the page it's going to. So only the flows about the
 * staff home open it, and a change to the home reruns only them.
 */
export async function logInAsStaff(page: Page, base: string, email = "staff@pauseai.uk", to?: string): Promise<void> {
  const form: Record<string, string> = to ? { email, [NEXT_PARAM]: to } : { email };
  const res = await page.request.post(`${base}${DEV_LOGIN_PATH}`, { form, maxRedirects: 0 });
  if (res.status() !== 303) throw new Error(`The dev login on ${base} refused ${email}: ${res.status()}`);
  if (!to) return;
  const landing = new URL(res.headers().location, base);
  if (`${landing.pathname}${landing.search}` !== to) throw new Error(`The dev login on ${base} won't land on ${to}`);
  await page.goto(`${base}${to}`);
}

/**
 * Puts `email`, this flow's staff member unless given, on All for each of
 * `categories`, as they would on Your account, so every notification in
 * them is theirs.
 */
export function putOnAll(database: string, categories: NotificationCategory[], email = staffEmail()) {
  runSql(
    database,
    `INSERT INTO deals_with (email, category) SELECT '${email}', unnest('{${categories.join(",")}}'::text[])
     ON CONFLICT DO NOTHING`,
  );
}

/** Gives this flow's staff member an account, then logs them in, landing on `to` if given (logInAsStaff). */
export async function logIn(page: Page, database: string, permissions: string[] = [], to?: string) {
  addStaffAccount(database, staffEmail(), permissions);
  return logInAsStaff(page, BASE, staffEmail(), to);
}

/** Opens the ⋯ menu at the top right of a broadcast's, mailing's or campaign's page: Copy, Edit, Watch (Watching). */
export async function openMore(page: Page) {
  await openBubble(page.getByRole("button", { name: emailCopy.watching.more }));
}
