// Supporters and events in a flow's database, as the hourly imports bring
// them, through their own routes, from the fake Luma calendar and CiviCRM.
import type { APIRequestContext, Page } from "@playwright/test";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";
import { addToLuma, type FlowLuma, type FlowLumaEvent } from "@/lib/server/fixtures/flow-luma";
import { runSql } from "@/scripts/fresh-database.mjs";
import { LUMA_DIR } from "../checkout.mjs";
import { BASE } from "./fixtures";

export { lumaEvent, lumaGuest } from "../luma-calendar";

/** Opens a supporter's history, folded at the foot of their page. */
export async function openHistory(page: Page) {
  const title = supportersCopy.supporters.detail.activityTitle;
  await page.locator("summary", { has: page.getByRole("heading", { name: title }) }).click();
}

/** Copies the fixture's UK chapter contacts from the fake CiviCRM into the flow's database through the hourly import's own route. */
export async function importCivicrm(request: APIRequestContext, base: string) {
  const res = await request.post(`${base}/api/cron/import-civicrm`, {
    headers: { Authorization: "Bearer fixture-cron-secret" },
  });
  if (!res.ok()) throw new Error(`CiviCRM import on ${base} failed: ${res.status()} ${await res.text()}`);
}

/** Copies the fixture Luma calendar into the flow's database through the hourly import's own route. */
export async function importLuma(request: APIRequestContext, base: string) {
  const res = await request.post(`${base}/api/cron/import-luma`, {
    headers: { Authorization: "Bearer fixture-cron-secret" },
  });
  if (!res.ok()) throw new Error(`Luma import on ${base} failed: ${res.status()} ${await res.text()}`);
}

/**
 * Has `email` follow the flow's Luma calendar, as `name`, since `since`, and
 * runs the import, which keeps them as a contact of the calendar's.
 */
export async function followLuma(
  request: APIRequestContext,
  database: string,
  { email, name, since }: { email: string; name: string; since: string },
) {
  const user = `usr-follows-${email.split("@")[0]}`;
  addToLuma(
    { contacts: [{ id: user, user_id: user, email, name, created_at: since }] },
    { scope: database, dir: LUMA_DIR },
  );
  await importLuma(request, BASE);
}

/**
 * Puts `events` on the flow's Luma calendar, beside the fixture's and any
 * it put there before, or with `alone`, in the fixture's place, and `guests` on the fixture's events, by event, and
 * runs the import, which
 * copies them into the flow's database and links each guest to a
 * supporter, as it does in production.
 */
export async function importFromLuma(
  request: APIRequestContext,
  database: string,
  events: FlowLumaEvent[],
  guests: FlowLuma["guests"] = {},
  { alone = false } = {},
) {
  addToLuma({ events, guests, alone }, { scope: database, dir: LUMA_DIR });
  // The events given are read again, guests and hosts, as the next run would minutes on; the flow's clock stands still.
  const given = [...events.map((event) => `'${event.id}'`), ...Object.keys(guests).map((id) => `'${id}'`)];
  if (given.length)
    runSql(
      database,
      `UPDATE luma_events SET guests_synced_at = NULL, hosts_synced_at = NULL WHERE id IN (${given.join(", ")})`,
    );
  await importLuma(request, BASE);
}
