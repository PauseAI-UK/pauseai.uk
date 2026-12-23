import "server-only";
import { z } from "zod";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { LUMA_WEBHOOK_TYPES } from "@/lib/keys/keys";
import type { HandlersOf } from "@/lib/server/webhook-route.server";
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
// (lib/keys/keys.ts), so the secret that signed it says whose it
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

/** Who signed a call: the organisation whose webhook secret did, and when. */
export type LumaSigner = { organisation: Organisation; at: Date };

/**
 * The organisation whose webhook secret signed a request, within the last
 * five minutes, and when it was signed; none if no organisation's did, as
 * when none has a secret.
 */
export async function signedByLuma(request: Request, body: string): Promise<LumaSigner | undefined> {
  for (const organisation of ORGANISATIONS) {
    const secret = await inOrganisation(organisation, () => organisationKey("luma-webhook"));
    const at = secret ? signedWith(secret, request, body) : undefined;
    if (at) return { organisation, at };
  }
  return undefined;
}

/** Luma's webhook of someone subscribing or unsubscribing, as far as we read it (https://public-api.luma.com/openapi.json, webhooks). */
const PERSON = z.object({ data: z.object({ email: z.string() }) });

/** What each type of webhook carries. */
export const LUMA_SHAPES = {
  "calendar.person.unsubscribed": PERSON,
  "calendar.person.subscribed": PERSON,
} satisfies Record<(typeof LUMA_WEBHOOK_TYPES)[number], unknown>;

/** The call a webhook came in, as far as its handler reads it: Luma's ID for the delivery, and when it was signed. */
type LumaCall = { id: string; by: Pick<LumaSigner, "at"> };

/**
 * What each type of webhook records: an opt-out from the calendar's emails,
 * kept by the delivery's ID, so once however often Luma sends it; or the
 * end of one when the address subscribes again. Each says whether it kept
 * anything: not for a redelivery, or a subscription with no opt-out to
 * close.
 */
export const lumaWebhookHandlers: HandlersOf<typeof LUMA_SHAPES, boolean, LumaCall> = {
  "calendar.person.unsubscribed": ({ data }, { id, by }) =>
    recordOptOut({
      address: data.email,
      list: "events",
      source: "luma-webhook",
      sourceRef: id,
      unsubscribedAt: by.at,
    }),
  "calendar.person.subscribed": ({ data }, { by }) => recordResubscribe(data.email, "events", by.at),
};
