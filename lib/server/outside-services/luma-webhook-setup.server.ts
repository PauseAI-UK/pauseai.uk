import "server-only";
import { LUMA_PAGE_SIZE, lumaList } from "./luma-api.server";

// The calendar's webhooks, as Luma's settings hold them, which the Keys page
// checks against what the site needs (lib/keys/checks.server.ts).

/**
 * A webhook of the calendar's: the address it sends to, the types of
 * webhook it sends ("*" for every type), whether it's sending or paused,
 * and the secret it signs with.
 */
export type LumaWebhookSetup = { url: string; types: string[]; active: boolean; secret: string };

/**
 * The calendar's webhooks (https://docs.luma.com/reference/get_v1-webhooks-list),
 * every page of them. Throws as lumaList does.
 */
export async function lumaWebhooks(): Promise<LumaWebhookSetup[]> {
  const webhooks: LumaWebhookSetup[] = [];
  let cursor: string | undefined;
  do {
    const params = new URLSearchParams({ pagination_limit: String(LUMA_PAGE_SIZE) });
    if (cursor) params.set("pagination_cursor", cursor);
    const page = await lumaList<{ url: string; event_types: string[]; status: string; secret: string }>(
      "/v1/webhooks/list",
      params,
    );
    webhooks.push(
      ...page.entries.map((webhook) => ({
        url: webhook.url,
        types: webhook.event_types,
        active: webhook.status === "active",
        secret: webhook.secret,
      })),
    );
    cursor = page.nextCursor;
  } while (cursor);
  return webhooks;
}
