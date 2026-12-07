// Supporters and events in a flow's database, as the hourly imports bring
// them, through their own routes, from the fake Luma calendar and CiviCRM.
import type { APIRequestContext } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { FlowLuma, FlowLumaEvent, FlowLumaGuest } from "@/lib/server/fixtures/flow-luma";
import { LUMA_DIR } from "../checkout.mjs";
import { BASE } from "./fixtures";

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

/** The Luma user of someone's `email`, as one made up for them has. */
const lumaUserOf = (email: string) => `usr-${email.split("@")[0].replaceAll(/[^a-z0-9]/g, "-")}`;

/**
 * A guest of `eventId` on Luma, registered by `person` at `at`, waiting for
 * approval if `pending`. `person.user` is their Luma user when they're one
 * of the fixture's; else one is made from their address.
 */
export function lumaGuest(
  eventId: string,
  person: { name: string; email: string; user?: string },
  at: string,
  pending = false,
): FlowLumaGuest {
  const user = person.user ?? lumaUserOf(person.email);
  return {
    id: `gst-${eventId}-${user}`,
    user_id: user,
    user_email: person.email,
    user_name: person.name,
    approval_status: pending ? "pending_approval" : "approved",
    registered_at: at,
  };
}

/**
 * An event on our Luma calendar, as a flow puts one there: public, taking
 * anyone who registers, held where `place` says or else online, with no tags
 * and no guests unless `more` gives them.
 */
export function lumaEvent(
  id: string,
  name: string,
  at: string,
  place: FlowLumaEvent["geo_address_json"],
  more: Partial<FlowLumaEvent> = {},
): FlowLumaEvent {
  return {
    id,
    name,
    url: `https://luma.com/${id.replace(/^evt-/, "")}`,
    start_at: at,
    created_at: "2026-09-01T10:00:00Z",
    visibility: "public",
    require_approval: false,
    location_type: place ? "offline" : "online",
    geo_address_json: place,
    tags: [],
    guests: [],
    ...more,
  };
}

/** Makes `luma` the flow on `database`'s part of the fake Luma calendar, in place of any it gave before (lib/server/fixtures/flow-luma.ts). */
function giveLuma(database: string, luma: FlowLuma) {
  mkdirSync(LUMA_DIR, { recursive: true });
  writeFileSync(join(LUMA_DIR, `${database}.json`), JSON.stringify(luma));
}

/**
 * Puts `events` on the flow's Luma calendar, beside the fixture's, and
 * `guests` on the fixture's events, by event, and runs the import, which
 * copies them into the flow's database and links each guest to a
 * supporter, as it does in production.
 */
export async function importFromLuma(
  request: APIRequestContext,
  database: string,
  events: FlowLumaEvent[],
  guests: FlowLuma["guests"] = {},
) {
  giveLuma(database, { events, guests });
  await importLuma(request, BASE);
}
