import "server-only";
import { z } from "zod";
import { LUMA_PAGE_SIZE, lumaList, lumaPost } from "./luma-api.server";

// The calendar's webhooks that were made through Luma's API, which the Keys
// page checks against what the site needs, and makes where there's none
// (lib/keys/checks.server.ts). Luma's API lists no webhook made by hand on
// the calendar's settings page, though that page shows those made here.

/**
 * A webhook of the calendar's: Luma's ID for it, the address it sends to,
 * the types of webhook it sends ("*" for every type), whether it's sending
 * or paused, and the secret it signs with, which Luma makes.
 */
export type LumaWebhookSetup = { id: string; url: string; types: string[]; active: boolean; secret: string };

/** A webhook as Luma's API gives it, listed or just made. */
const WEBHOOK = z.object({
  id: z.string(),
  url: z.string(),
  event_types: z.array(z.string()),
  status: z.string(),
  secret: z.string(),
});

const setupOf = (webhook: z.infer<typeof WEBHOOK>): LumaWebhookSetup => ({
  id: webhook.id,
  url: webhook.url,
  types: webhook.event_types,
  active: webhook.status === "active",
  secret: webhook.secret,
});

/**
 * The calendar's webhooks that were made through the API
 * (https://docs.luma.com/reference/get_v1-webhooks-list), every page of
 * them. Throws as lumaList does.
 */
export async function lumaWebhooks(): Promise<LumaWebhookSetup[]> {
  const webhooks: LumaWebhookSetup[] = [];
  let cursor: string | undefined;
  do {
    const params = new URLSearchParams({ pagination_limit: String(LUMA_PAGE_SIZE) });
    if (cursor) params.set("pagination_cursor", cursor);
    const page = await lumaList("/v1/webhooks/list", WEBHOOK, params);
    webhooks.push(...page.entries.map(setupOf));
    cursor = page.nextCursor;
  } while (cursor);
  return webhooks;
}

/**
 * Makes the calendar a webhook to `url` that sends `types`
 * (https://docs.luma.com/reference/post_v2-webhooks-create): the webhook,
 * sending from the start, with the secret Luma made for it. Sent twice, it
 * makes two. Throws as lumaPost does.
 */
export async function makeLumaWebhook(url: string, types: readonly string[]): Promise<LumaWebhookSetup> {
  return setupOf(await lumaPost("/v2/webhooks/create", WEBHOOK, { url, event_types: types }, "once"));
}
