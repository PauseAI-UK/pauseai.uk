import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { now } from "@/lib/now";
import { ORGANISATIONS, type Organisation } from "@/lib/organisations";
import { organisationKey } from "@/lib/server/organisation-keys.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { recordOptOut, recordResubscribe } from "@/lib/supporters/opt-outs.server";

// What Luma tells us about a calendar's people: someone opted out of its
// emails (an unsubscribe, a block or a spam report; Luma doesn't say which),
// or subscribed to it. Each organisation's calendar has a webhook of its own,
// all at the one address, and Luma signs each request with its webhook's
// secret, the organisation's key to "luma-webhook"
// (lib/organisation-keys.ts), so the secret that signed it says whose it
// is. Luma sends it again, three more times over seven minutes, unless it's
// answered 2xx.

/** How old a signed timestamp may be, in seconds, before the request is refused. */
const MAX_AGE_SECONDS = 5 * 60;

/**
 * Whether a request was signed by Luma within the last five minutes with
 * `secret`: its Webhook-Signature is "t=<unix seconds>,v1=<hex>", the
 * HMAC-SHA256 of "<t>.<raw body>" with the secret. Returns the signed
 * timestamp, as a Date, for the record of when.
 */
function signedWith(secret: string, request: Request, body: string): Date | undefined {
  const parts = new Map(
    (request.headers.get("webhook-signature") ?? "").split(",").map((part) => {
      const [key, ...value] = part.trim().split("=");
      return [key, value.join("=")] as const;
    }),
  );
  const timestamp = parts.get("t") ?? "";
  if (!/^\d+$/.test(timestamp)) return undefined;
  if (Math.abs(Number(timestamp) - now().getTime() / 1000) > MAX_AGE_SECONDS) return undefined;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex"));
  const given = Buffer.from(parts.get("v1") ?? "");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined;
  return new Date(Number(timestamp) * 1000);
}

/**
 * The organisation whose webhook secret signed a request, within the last
 * five minutes, and when it was signed; none if no organisation's did, as
 * when none has a secret.
 */
export async function signedByLuma(
  request: Request,
  body: string,
): Promise<{ organisation: Organisation; at: Date } | undefined> {
  for (const organisation of ORGANISATIONS) {
    const secret = await inOrganisation(organisation, () => organisationKey("luma-webhook"));
    const at = secret ? signedWith(secret, request, body) : undefined;
    if (at) return { organisation, at };
  }
  return undefined;
}

/** Luma's webhook payload, as far as we read it. */
export type LumaWebhook = {
  type?: string;
  data?: { email?: string; user?: { email?: string } };
};

/**
 * Records what a webhook said: an opt-out from the calendar's emails, or the
 * end of one when the address subscribes again. Returns whether it kept
 * anything: not for a redelivery, a subscription with no opt-out to close,
 * or any other kind of webhook.
 */
export async function recordLumaWebhook(payload: LumaWebhook, webhookId: string, at: Date): Promise<boolean> {
  const address = payload.data?.email ?? payload.data?.user?.email;
  if (!address) return false;
  if (payload.type === "calendar.person.unsubscribed") {
    return recordOptOut({
      address,
      list: "events",
      source: "luma-webhook",
      sourceRef: webhookId,
      unsubscribedAt: at,
    });
  }
  if (payload.type === "calendar.person.subscribed") return recordResubscribe(address, "events", at);
  return false;
}
