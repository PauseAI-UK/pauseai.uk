// A second organisation in a flow: asking the build to answer as its
// address, and its own staff accounts and supporters in the flow's
// database.
import { execFileSync } from "node:child_process";
import type { Page } from "@playwright/test";
import type { Organisation } from "@/lib/organisations";
import { FIXTURE_HOST_HEADER } from "@/lib/server/fixtures/fixture-env.mjs";
import { databaseUrl, runSql } from "@/scripts/fresh-database.mjs";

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
 * Gives `organisation` supporters of its own in a flow's database: each of
 * `people` a contact of its CiviCRM chapter's, on its newsletter, linked
 * to a supporter by the site's own linking (scripts/link-supporters.mjs),
 * as its import would leave them.
 */
export function addSupportersAt(
  database: string,
  organisation: Organisation,
  people: { first: string; last: string; email: string }[],
) {
  const rows = people.map(
    ({ first, last, email }, i) =>
      `(${9000 + i}, '${email}', '${first}', '${last}', false, fixture.now(), false, fixture.now(), false, fixture.now(),
        false, fixture.now(), false, fixture.now(), 'subscribed', fixture.now(), 'not_on_list', fixture.now(), ${organisation.id})`,
  );
  runSql(
    database,
    `INSERT INTO civicrm_contacts (contact_id, email, first_name, last_name, on_hold, on_hold_since,
       no_bulk_email, no_bulk_email_since, do_not_email, do_not_email_since, do_not_phone, do_not_phone_since,
       do_not_sms, do_not_sms_since, newsletter, newsletter_since, volunteer_updates, volunteer_updates_since, org_id)
     VALUES ${rows.join(", ")}`,
  );
  execFileSync("node", ["scripts/link-supporters.mjs"], {
    env: { ...process.env, NETLIFY_DB_URL: databaseUrl(database) },
    stdio: ["ignore", "ignore", "inherit"],
  });
}
