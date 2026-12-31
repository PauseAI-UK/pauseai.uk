import "server-only";
import { z } from "zod";
import { timingSafeEqual } from "node:crypto";
import { now } from "@/lib/now";
import { ORGANISATIONS, type Organisation } from "@/lib/organisations";
import { query } from "@/lib/server/db.server";
import { addSendEvent } from "./sends.server";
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

/** Postmark's bounce and spam complaint webhooks' payloads, as far as we read them (https://postmarkapp.com/developer/webhooks/bounce-webhook). */
const problemRecord = <Type extends string>(type: Type) =>
  z.object({
    RecordType: z.literal(type),
    /** The bounce's own ID. */
    ID: z.number(),
    MessageID: z.string(),
    Type: z.string(),
    Description: z.string(),
    Email: z.string(),
    /** Whether Postmark suppressed the address because of it. */
    Inactive: z.boolean(),
    /** Whether Postmark would send to it again if asked. */
    CanActivate: z.boolean(),
  });

/**
 * The records the bounce and delivery webhooks bring that the site handles,
 * by their type, as Postmark names each in its RecordType.
 */
export const POSTMARK_SHAPES = {
  Delivery: z.object({ MessageID: z.string(), DeliveredAt: z.string() }),
  Bounce: problemRecord("Bounce"),
  SpamComplaint: problemRecord("SpamComplaint"),
};
export type PostmarkBounce = z.infer<typeof POSTMARK_SHAPES.Bounce>;
type PostmarkProblem = PostmarkBounce | z.infer<typeof POSTMARK_SHAPES.SpamComplaint>;

/**
 * Whether a bounce is an automatic reply, such as an out-of-office, sent to
 * the email's bounce address (Return-Path) rather than its From.
 */
export function isAutoResponder(payload: PostmarkBounce): boolean {
  return payload.Type === "AutoResponder";
}

/** A record's problem in Postmark's words, as any provider's, of the kind given. */
function problemOf(payload: PostmarkProblem, kind: DeliveryProblem["kind"]): DeliveryProblem {
  return {
    address: payload.Email,
    messageId: payload.MessageID,
    kind,
    reason: payload.Description,
    canReset: payload.CanActivate,
    details: { type: payload.Type },
  };
}

/**
 * A Bounce record's problem: hard when Postmark suppressed the address,
 * else soft. An automatic reply, which Postmark reports as a bounce though
 * the email was delivered (isAutoResponder), isn't one.
 */
export function bounceProblem(payload: PostmarkBounce): DeliveryProblem {
  return problemOf(payload, payload.Inactive ? "hard" : "soft");
}

/** A SpamComplaint record's problem. */
export function complaintProblem(payload: PostmarkProblem): DeliveryProblem {
  return problemOf(payload, "complaint");
}

/** Postmark's delivery webhook's payload, as far as we read it. */
type PostmarkDelivery = z.infer<typeof POSTMARK_SHAPES.Delivery>;

/**
 * Keeps on an email's send, once, that it was delivered, from a Delivery
 * record, which the broadcast stream's webhook brings; and marks the copy
 * of a broadcast it was, if it was one, delivered. One we have no send of
 * changes nothing.
 */
export async function recordDelivery(payload: PostmarkDelivery): Promise<void> {
  const at = !Number.isNaN(Date.parse(payload.DeliveredAt)) ? new Date(payload.DeliveredAt) : now();
  const [send] = await query<{ id: number; copy: number | null }>(
    `SELECT id::int AS id, broadcast_message_id::int AS copy FROM sends WHERE provider = 'postmark' AND message_id = $1`,
    [payload.MessageID],
  );
  if (!send) return;
  await addSendEvent(send.id, "delivered", at);
  if (send.copy !== null) {
    await query("UPDATE broadcast_messages SET status = 'delivered' WHERE id = $1 AND status = 'sent'", [send.copy]);
  }
}
