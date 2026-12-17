import { type LumaWebhook, lumaWebhookHandlers, signedByLuma } from "@/lib/events/luma-webhooks.server";
import { LUMA_WEBHOOK_TYPES } from "@/lib/keys/keys";
import { eventProblems } from "@/lib/events/sent-copy";
import { oneEvent, webhookRoute } from "@/lib/server/webhook-route.server";

/**
 * Luma's webhook: someone unsubscribed from a calendar's emails, or
 * subscribed. Says whether it recorded anything.
 */
export const POST = webhookRoute({
  from: "Luma",
  // The secret that signed the call says which organisation's calendar it's about, whichever address it came to.
  verify: signedByLuma,
  // Luma's ID for the delivery, the same each time it sends it: an opt-out is kept by it, so once.
  id: (request: Request) => request.headers.get("webhook-id"),
  body: "json",
  events: oneEvent<LumaWebhook>((payload) => payload.type),
  types: LUMA_WEBHOOK_TYPES,
  handlers: lumaWebhookHandlers,
  problems: { unreadable: eventProblems.webhookNotRecorded() },
  answer: (recorded: boolean[]) => ({ recorded: recorded.some(Boolean) }),
});
