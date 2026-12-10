// Logging staff in, for the flows of the staff pages: each flow's own staff
// address, its account, and the fixture build's dev login. The staff-login
// section logs in with Google itself.
import type { Page } from "@playwright/test";
import { DEV_LOGIN_PATH, NEXT_PARAM } from "@/lib/accounts/session";
import type { NotificationPartId } from "@/lib/email/notification-kinds";
import { runSql } from "@/scripts/fresh-database.mjs";
import { addNewRowsTo } from "./rows";
import { BASE, expect, expectConsole } from "./fixtures";
import { shellCopy } from "@/app/(staff)/staff/_components/shell/copy";
import { sectionOf, type StaffPartId } from "@/lib/staff-sections";
import { openBubble } from "./settle";
import { flowId } from "./flow-id";

/** This flow's own staff address: flows run alongside each other (flowId). Short, as real ones are. */
export const staffEmail = () => `staff-${flowId()}@pauseai.uk`;

/**
 * Each of `people`, a staff address and why they started, watching
 * mailing `mailing` (a broadcast is one), as acting on it on the site leaves
 * them: for a broadcast or mailing a flow makes in the database. Each gets a
 * staff account opening Supporters, Politicians and Outreach, as only
 * staff watch, and making or scheduling a broadcast takes Supporters.
 */
export function watchedBy(database: string, mailing: string, people: [email: string, why: string][]) {
  for (const [email] of people) addStaffAccount(database, email, WITH_SUPPORTERS);
  addNewRowsTo(database, "watchers", ...people.map(([email, why]) => ({ mailing_id: Number(mailing), email, why })));
}

/** What a flow's staff member opens unless it says: every part but Supporters' and Admin's, which keeps Scheduled jobs. */
export const STAFF = ["politicians", "outreach", "admin/scheduled-jobs"];

/** Every part but Admin's, which keeps Scheduled jobs. */
export const WITH_SUPPORTERS = ["supporters", ...STAFF];

/** Every section, so every part. */
export const EVERYTHING = ["admin", "outreach", "politicians", "supporters"];

/**
 * Gives `email` a staff account in a flow's database, opening `permissions`,
 * as an admin would on /staff/admin/accounts. Logging in without one makes one
 * that opens what a new account does.
 */
export function addStaffAccount(database: string, email: string, permissions: string[] = STAFF) {
  const list = `{${permissions.join(",")}}`;
  runSql(
    database,
    `INSERT INTO staff_accounts (email, added_by) VALUES ('${email}', 'admin@pauseai.uk') ON CONFLICT (email) DO NOTHING;
     INSERT INTO staff_permissions (email, permissions) VALUES ('${email}', '${list}')
     ON CONFLICT (email, org_id) DO UPDATE SET permissions = '${list}'`,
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
 * `parts`, as they would on Your account, so every notification in
 * them is theirs.
 */
export function putOnAll(database: string, parts: NotificationPartId[], email = staffEmail()) {
  addNewRowsTo(database, "deals_with", ...parts.map((part) => ({ email, part })));
}

/** Gives this flow's staff member an account, then logs them in, landing on `to` if given (logInAsStaff). */
export async function logIn(page: Page, database: string, permissions: string[] = STAFF, to?: string) {
  addStaffAccount(database, staffEmail(), permissions);
  return logInAsStaff(page, BASE, staffEmail(), to);
}

/** Opens the bubble of who's watching at the top right of a broadcast's, mailing's or campaign's page, Watch or Stop watching at its foot (Watching). */
export async function openWatching(page: Page) {
  await openBubble(page.getByRole("button", { name: /watching this/ }));
}

/**
 * For a flow that opens a page its staff member can't: the browser logs
 * the page's 403, which the console check would otherwise fail on.
 */
export const opensClosedPages = () => expectConsole(/status of 403 \(Forbidden\)/);

/** Expects `page` to be the page saying its staff member hasn't the permission `part` needs, naming it as the strip does. */
export async function expectClosed(page: Page, part: StaffPartId) {
  const copy = shellCopy.forbidden;
  const name = shellCopy.nav.parts[part];
  const section = shellCopy.nav.sections[sectionOf(part)];
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.title);
  await expect(
    page.getByText(copy.words(name === section ? copy.alone(name) : copy.within(name, section))),
  ).toBeVisible();
}
