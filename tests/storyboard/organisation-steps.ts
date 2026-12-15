// A second organisation in a flow: asking the build to answer as its
// address, and its own staff accounts, supporters, postal codes and Luma
// key in the flow's database.
import { execFileSync } from "node:child_process";
import type { Page } from "@playwright/test";
import type { NotificationPartId } from "@/lib/email/notification-kinds";
import type { Organisation } from "@/lib/organisations";
import { FIXTURE_HOST_HEADER } from "@/lib/server/fixtures/fixture-env.mjs";
import { TREATY_MARCH_FORM } from "@/lib/content/ai-treaty-now/march";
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
 * Puts `email` on All for each of `parts` at `organisation`, in a flow's
 * database, as they would on Your account there, so every notification in
 * them at that organisation is theirs.
 */
export function putOnAllAt(database: string, organisation: Organisation, email: string, parts: NotificationPartId[]) {
  const rows = parts.map((part) => `('${email}', '${part}', ${organisation.id})`);
  runSql(database, `INSERT INTO deals_with (email, part, org_id) VALUES ${rows.join(", ")} ON CONFLICT DO NOTHING`);
}

/** The march's event on AI Treaty Now's Luma calendar (TREATY_MARCH_EVENT_ID in lib/events/march.server.ts, which a flow can't import). */
const MARCH_EVENT = "evt-bIbpR6iCtyjwORE";

/**
 * Gives `organisation` supporters of its own in a flow's database: each of
 * `people` a sign-up on its march's form (TREATY_MARCH_FORM), with the
 * postal code given if any, sent to the march's event on Luma, linked to a
 * supporter by the site's own linking (scripts/link-supporters.mjs), as
 * the form would leave them.
 */
export function addSupportersAt(
  database: string,
  organisation: Organisation,
  people: { first: string; last: string; email: string; postalCode?: string }[],
) {
  const rows = people.map(
    ({ first, last, email, postalCode }) =>
      `('${first} ${last}', '${email}', ${postalCode ? `'${postalCode}'` : "NULL"})`,
  );
  runSql(
    database,
    `WITH entries AS (
       INSERT INTO form_entries (form, created_at, name, email, postcode, contact_consent, org_id)
       SELECT '${TREATY_MARCH_FORM}', fixture.now(), e.name, e.email, e.postcode, false, ${organisation.id}
       FROM (VALUES ${rows.join(", ")}) AS e(name, email, postcode)
       RETURNING id
     )
     INSERT INTO form_entry_luma (entry_id, event_id, status, org_id)
     SELECT id, '${MARCH_EVENT}', 'added', ${organisation.id} FROM entries`,
  );
  execFileSync("node", ["scripts/link-supporters.mjs"], {
    env: { ...process.env, NETLIFY_DB_URL: databaseUrl(database) },
    stdio: ["ignore", "ignore", "inherit"],
  });
}

/**
 * Gives `organisation` postal codes in its list, in a flow's database, as
 * its import of them would (lib/jobs/postal-codes-import.server.ts): each
 * code's place, its region's code, such as a state's, and where it is.
 */
export function addPostalCodesAt(
  database: string,
  organisation: Organisation,
  codes: { code: string; place: string; region: string; latitude: number; longitude: number }[],
) {
  const rows = codes.map(
    ({ code, place, region, latitude, longitude }) =>
      `('${code}', '${place}', '${region}', ${latitude}, ${longitude}, ${organisation.id})`,
  );
  runSql(
    database,
    `INSERT INTO postcode_places (postcode, place, region, latitude, longitude, org_id) VALUES ${rows.join(", ")}`,
  );
}

/**
 * Gives `organisation` a Luma key, "key-for-the-treaty", in a flow's
 * database, as an admin pasting it into its Keys page would: sealed with
 * the fixtures' ORG_KEYS_KEY (lib/server/fixtures/fixture-env.mjs), as
 * lib/server/sealed.server.ts seals one, with a fixed IV. The fixture
 * Luma lists AI Treaty Now's calendar for it (treatyKey() in
 * lib/server/fixtures/fakes/luma.ts).
 */
export function addLumaKeyAt(database: string, organisation: Organisation) {
  const sealed = "\\x070707070707070707070707ea36a43d032b96c9434cbc3c204f6fe942708e557b28f18148d1ed6076a97d182b2e";
  runSql(
    database,
    `INSERT INTO organisation_keys (org_id, service, secret, set_by) VALUES (${organisation.id}, 'luma', '${sealed}', 'admin@pauseai.uk')`,
  );
}
