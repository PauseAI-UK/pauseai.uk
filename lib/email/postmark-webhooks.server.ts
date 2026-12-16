import "server-only";
import { timingSafeEqual } from "node:crypto";
import { now } from "@/lib/now";
import { ORGANISATIONS, type Organisation } from "@/lib/organisations";
import { query } from "@/lib/server/db.server";
import { currentOrganisation, inOrganisation } from "@/lib/server/organisation.server";
import { organisationKey } from "@/lib/server/organisation-keys.server";
import type { DeliveryProblem } from "./email.server";

// What Postmark tells us of the emails we send: bounces and spam complaints,
// and deliveries of copies of broadcasts. Its inbound webhook, replies to
// letters, is letters' (lib/letters/inbound.server.ts). Postmark doesn't sign
// webhooks, so each webhook URL carries a username and password (basic auth,
// over HTTPS), each organisation's own, which its Keys page makes
// (`postmark-webhook` in lib/keys/keys.ts), and requests without them are
// refused.

/** Whether a webhook request carries `organisation`'s username and password. Without them set, none does. */
async function carries(request: Request, organisation: Organisation): Promise<boolean> {
  const credentials = await inOrganisation(organisation, () => organisationKey("postmark-webhook"));
  if (!credentials) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Basic ${Buffer.from(credentials).toString("base64")}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Whether a webhook request carries the username and password of the organisation whose address it came to. */
export async function isPostmark(request: Request): Promise<boolean> {
  return carries(request, await currentOrganisation());
}

/**
 * The organisation whose username and password a webhook request carries,
 * whichever address it came to: each organisation's Postmark server sends
 * its own.
 */
export async function signedByPostmark(request: Request): Promise<{ organisation: Organisation } | undefined> {
  for (const organisation of ORGANISATIONS) {
    if (await carries(request, organisation)) return { organisation };
  }
  return undefined;
}

/** Postmark's bounce and spam complaint webhooks' payloads, as far as we read them. */
export type PostmarkProblem = {
  RecordType?: string;
  /** The bounce's own ID. */
  ID?: number;
  MessageID?: string;
  Type?: string;
  Description?: string;
  Email?: string;
  /** Whether Postmark suppressed the address because of it. */
  Inactive?: boolean;
  /** Whether Postmark would send to it again if asked. */
  CanActivate?: boolean;
};

/**
 * Whether a bounce is an automatic reply, such as an out-of-office, sent to
 * the email's bounce address (Return-Path) rather than its From.
 */
export function isAutoResponder(payload: PostmarkProblem): boolean {
  return payload.RecordType === "Bounce" && payload.Type === "AutoResponder";
}

/**
 * The types of record the bounce and delivery webhooks bring that the site
 * handles, as Postmark names each in its RecordType.
 */
export const POSTMARK_RECORD_TYPES = ["Delivery", "Bounce", "SpamComplaint"] as const;

/** A record's problem in Postmark's words, as any provider's, of the kind given. Undefined for one that names no address. */
function problemOf(payload: PostmarkProblem, kind: DeliveryProblem["kind"]): DeliveryProblem | undefined {
  if (!payload.Email) return undefined;
  return {
    address: payload.Email,
    messageId: payload.MessageID ?? null,
    kind,
    reason: payload.Description ?? "",
    canReset: payload.CanActivate === true,
    details: { type: payload.Type },
  };
}

/**
 * A Bounce record's problem: hard when Postmark suppressed the address,
 * else soft. Undefined for an automatic reply, which Postmark reports as a
 * bounce: the email was delivered.
 */
export function bounceProblem(payload: PostmarkProblem): DeliveryProblem | undefined {
  return isAutoResponder(payload) ? undefined : problemOf(payload, payload.Inactive ? "hard" : "soft");
}

/** A SpamComplaint record's problem. */
export function complaintProblem(payload: PostmarkProblem): DeliveryProblem | undefined {
  return problemOf(payload, "complaint");
}

/**
 * A record's bounce or complaint, whatever its type, for what's handed one
 * without its type sorted (lib/mailings/channels.server.ts). Undefined for
 * any other record.
 */
export function deliveryProblem(payload: PostmarkProblem): DeliveryProblem | undefined {
  if (payload.RecordType === "SpamComplaint") return complaintProblem(payload);
  return payload.RecordType === "Bounce" ? bounceProblem(payload) : undefined;
}

/** Postmark's delivery webhook's payload, as far as we read it. */
export type PostmarkDelivery = { RecordType?: string; MessageID?: string; DeliveredAt?: string };

/** A record either webhook brings, as far as we read it. */
export type PostmarkRecord = PostmarkProblem & PostmarkDelivery;

/**
 * Marks a copy of a broadcast delivered, once, from a Delivery record,
 * which the broadcast stream's webhook brings: a delivery of anything else
 * changes nothing.
 */
export async function recordDelivery(payload: PostmarkDelivery): Promise<void> {
  const at = payload.DeliveredAt && !Number.isNaN(Date.parse(payload.DeliveredAt)) ? payload.DeliveredAt : now();
  await query(
    `WITH copy AS (
       UPDATE broadcast_messages SET status = 'delivered' WHERE provider_message_id = $1 AND status = 'sent' RETURNING id)
     INSERT INTO broadcast_message_events (message_id, kind, at) SELECT id, 'delivered', $2 FROM copy`,
    [payload.MessageID ?? null, at],
  );
}
