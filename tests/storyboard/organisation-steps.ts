// A second organisation in a flow: asking the build to answer as its
// address, and its own staff accounts and supporters in the flow's
// database.
import type { APIRequestContext, Page } from "@playwright/test";
import type { Organisation } from "@/lib/organisations";
import { FIXTURE_HOST_HEADER } from "@/lib/server/fixtures/fixture-env.mjs";
import { runSql } from "@/scripts/fresh-database.mjs";

/**
 * From now on, everything `page` and its context ask the build for is
 * answered as `organisation`'s address, as a visitor at aitreaty.now gets
 * (FIXTURE_HOST_HEADER, lib/server/fixtures/fixture-env.mjs); with none,
 * as the build's own again, which is every organisation's site at once and
 * PauseAI UK's staff pages.
 */
export async function visitAs(page: Page, organisation?: Organisation) {
  await page
    .context()
    .setExtraHTTPHeaders(organisation ? { [FIXTURE_HOST_HEADER]: new URL(organisation.origin).host } : {});
}

/**
 * Gives `email` what `permissions` tick at `organisation`, in a flow's
 * database, as one of its admins would on its Accounts page, with a staff
 * account if they've none.
 */
export function addStaffAccountAt(database: string, organisation: Organisation, email: string, permissions: string[]) {
  const list = `{${permissions.join(",")}}`;
  runSql(
    database,
    `INSERT INTO staff_accounts (email, added_by) VALUES ('${email}', 'admin@pauseai.uk') ON CONFLICT (email) DO NOTHING;
     INSERT INTO staff_permissions (email, permissions, org_id) VALUES ('${email}', '${list}', ${organisation.id})
     ON CONFLICT (email, org_id) DO UPDATE SET permissions = '${list}'`,
  );
}

/**
 * Copies the fake CiviCRM's contacts into the flow's database as
 * `organisation`'s, through the hourly import's own route, as its run for
 * that organisation does.
 */
export async function importCivicrmFor(request: APIRequestContext, base: string, organisation: Organisation) {
  const res = await request.post(`${base}/api/cron/import-civicrm`, {
    headers: { Authorization: "Bearer fixture-cron-secret" },
    data: JSON.stringify({ org: organisation.id }),
  });
  if (!res.ok()) throw new Error(`CiviCRM import on ${base} failed: ${res.status()} ${await res.text()}`);
}
